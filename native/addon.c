#include "hdhomerun.h"
#include <node_api.h>

#define MAX_DEVICES 64
#define MAX_TUNERS 64

struct tuner {
	struct hdhomerun_tuner_status_t status;
	bool ok;
	char *vchannel;
	char *streaminfo;
	char *target;
};

struct job {
	napi_async_work work;
	napi_deferred deferred;
	void (*run)(struct job *job);
	napi_value (*to_js)(napi_env env, struct job *job);
	char error[320];

	struct hdhomerun_discover_device_t devices[MAX_DEVICES];
	int device_count;

	char ip[256];
	uint32_t tuner_count;
	struct tuner tuners[MAX_TUNERS];
};

static void set_str(napi_env env, napi_value obj, const char *key, const char *value)
{
	napi_value v;
	if (napi_create_string_utf8(env, value ? value : "", NAPI_AUTO_LENGTH, &v) == napi_ok) {
		napi_set_named_property(env, obj, key, v);
	}
}

static void set_u32(napi_env env, napi_value obj, const char *key, uint32_t value)
{
	napi_value v;
	if (napi_create_uint32(env, value, &v) == napi_ok) {
		napi_set_named_property(env, obj, key, v);
	}
}

static void set_bool(napi_env env, napi_value obj, const char *key, bool value)
{
	napi_value v;
	if (napi_get_boolean(env, value, &v) == napi_ok) {
		napi_set_named_property(env, obj, key, v);
	}
}

static void job_free(struct job *job)
{
	for (uint32_t i = 0; i < MAX_TUNERS; i++) {
		free(job->tuners[i].vchannel);
		free(job->tuners[i].streaminfo);
		free(job->tuners[i].target);
	}
	free(job);
}

static void job_execute(napi_env env, void *data)
{
	struct job *job = (struct job *)data;
	(void)env;
	job->run(job);
}

static void job_complete(napi_env env, napi_status status, void *data)
{
	struct job *job = (struct job *)data;

	if (status != napi_ok && !job->error[0]) {
		snprintf(job->error, sizeof(job->error), "libhdhomerun call was cancelled");
	}

	if (job->error[0]) {
		napi_value message, error;
		napi_create_string_utf8(env, job->error, NAPI_AUTO_LENGTH, &message);
		napi_create_error(env, NULL, message, &error);
		napi_reject_deferred(env, job->deferred, error);
	} else {
		napi_resolve_deferred(env, job->deferred, job->to_js(env, job));
	}

	napi_delete_async_work(env, job->work);
	job_free(job);
}

/* takes ownership of job */
static napi_value job_start(napi_env env, struct job *job)
{
	napi_value promise, name;

	if (napi_create_promise(env, &job->deferred, &promise) != napi_ok ||
	    napi_create_string_utf8(env, "libhdhomerun", NAPI_AUTO_LENGTH, &name) != napi_ok ||
	    napi_create_async_work(env, NULL, name, job_execute, job_complete, job, &job->work) != napi_ok) {
		job_free(job);
		napi_throw_error(env, NULL, "could not start libhdhomerun call");
		return NULL;
	}
	if (napi_queue_async_work(env, job->work) != napi_ok) {
		napi_delete_async_work(env, job->work);
		job_free(job);
		napi_throw_error(env, NULL, "could not start libhdhomerun call");
		return NULL;
	}
	return promise;
}

/* ---- discover() ---- */

static void discover_run(struct job *job)
{
	int found = hdhomerun_discover_find_devices_custom_v2(0, HDHOMERUN_DEVICE_TYPE_TUNER,
		HDHOMERUN_DEVICE_ID_WILDCARD, job->devices, MAX_DEVICES);
	/* negative result is a socket error */
	job->device_count = found > 0 ? found : 0;
}

static napi_value discover_to_js(napi_env env, struct job *job)
{
	napi_value list;
	napi_create_array(env, &list);

	for (int i = 0; i < job->device_count; i++) {
		const struct hdhomerun_discover_device_t *d = &job->devices[i];
		char ip[16], id[9];
		snprintf(ip, sizeof(ip), "%u.%u.%u.%u", (unsigned)(d->ip_addr >> 24) & 0xFF,
			(unsigned)(d->ip_addr >> 16) & 0xFF, (unsigned)(d->ip_addr >> 8) & 0xFF,
			(unsigned)d->ip_addr & 0xFF);
		snprintf(id, sizeof(id), "%08X", (unsigned)d->device_id);

		napi_value obj;
		napi_create_object(env, &obj);
		set_str(env, obj, "ip", ip);
		set_str(env, obj, "deviceId", id);
		set_u32(env, obj, "tunerCount", d->tuner_count);
		set_str(env, obj, "deviceAuth", d->device_auth);
		set_str(env, obj, "baseUrl", d->base_url);
		napi_set_element(env, list, (uint32_t)i, obj);
	}
	return list;
}

static napi_value discover(napi_env env, napi_callback_info info)
{
	(void)info;
	struct job *job = (struct job *)calloc(1, sizeof(*job));
	if (!job) {
		napi_throw_error(env, NULL, "out of memory");
		return NULL;
	}
	job->run = discover_run;
	job->to_js = discover_to_js;
	return job_start(env, job);
}

/* ---- tunerStatus(ip, count) ---- */

static char *get_var(struct hdhomerun_device_t *hd, uint32_t tuner, const char *var)
{
	char name[64];
	char *value = NULL;
	char *error = NULL;
	snprintf(name, sizeof(name), "/tuner%u/%s", (unsigned)tuner, var);
	if (hdhomerun_device_get_var(hd, name, &value, &error) <= 0 || error || !value) {
		return NULL;
	}
	/* the next device call overwrites value */
	return strdup(value);
}

static void tuner_status_run(struct job *job)
{
	struct hdhomerun_device_t *hd = hdhomerun_device_create_from_str(job->ip, NULL);
	if (!hd) {
		snprintf(job->error, sizeof(job->error), "could not open device at %s", job->ip);
		return;
	}

	for (uint32_t i = 0; i < job->tuner_count; i++) {
		struct tuner *t = &job->tuners[i];
		hdhomerun_device_set_tuner(hd, i);
		t->ok = hdhomerun_device_get_tuner_status(hd, NULL, &t->status) > 0;
		t->vchannel = get_var(hd, i, "vchannel");
		t->streaminfo = get_var(hd, i, "streaminfo");
		t->target = get_var(hd, i, "target");
	}
	hdhomerun_device_destroy(hd);
}

static napi_value tuner_status_to_js(napi_env env, struct job *job)
{
	napi_value list;
	napi_create_array(env, &list);

	for (uint32_t i = 0; i < job->tuner_count; i++) {
		const struct tuner *t = &job->tuners[i];
		napi_value obj;
		napi_create_object(env, &obj);
		set_bool(env, obj, "ok", t->ok);
		set_str(env, obj, "channel", t->status.channel);
		set_str(env, obj, "lock", t->status.lock_str);
		set_bool(env, obj, "signalPresent", t->status.signal_present);
		set_u32(env, obj, "signalStrength", t->status.signal_strength);
		set_u32(env, obj, "signalQuality", t->status.signal_to_noise_quality);
		set_u32(env, obj, "symbolQuality", t->status.symbol_error_quality);
		set_u32(env, obj, "bitrate", t->status.raw_bits_per_second);
		set_str(env, obj, "vchannel", t->vchannel);
		set_str(env, obj, "streaminfo", t->streaminfo);
		set_str(env, obj, "target", t->target);
		napi_set_element(env, list, i, obj);
	}
	return list;
}

static napi_value tuner_status(napi_env env, napi_callback_info info)
{
	size_t argc = 2;
	napi_value argv[2];
	napi_get_cb_info(env, info, &argc, argv, NULL, NULL);

	struct job *job = (struct job *)calloc(1, sizeof(*job));
	if (!job) {
		napi_throw_error(env, NULL, "out of memory");
		return NULL;
	}
	if (argc < 2 ||
	    napi_get_value_string_utf8(env, argv[0], job->ip, sizeof(job->ip), NULL) != napi_ok ||
	    napi_get_value_uint32(env, argv[1], &job->tuner_count) != napi_ok) {
		job_free(job);
		napi_throw_type_error(env, NULL, "expected (ip: string, count: number)");
		return NULL;
	}
	if (job->tuner_count > MAX_TUNERS) {
		job->tuner_count = MAX_TUNERS;
	}
	job->run = tuner_status_run;
	job->to_js = tuner_status_to_js;
	return job_start(env, job);
}

static napi_value init(napi_env env, napi_value exports)
{
	napi_property_descriptor props[] = {
		{"discover", NULL, discover, NULL, NULL, NULL, napi_enumerable, NULL},
		{"tunerStatus", NULL, tuner_status, NULL, NULL, NULL, napi_enumerable, NULL},
	};
	napi_define_properties(env, exports, sizeof(props) / sizeof(props[0]), props);
	return exports;
}

NAPI_MODULE(hdhomerun, init)
