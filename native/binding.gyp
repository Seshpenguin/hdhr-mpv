{
  "targets": [
    {
      "target_name": "hdhomerun",
      "sources": [
        "addon.c",
        "libhdhomerun/hdhomerun_channels.c",
        "libhdhomerun/hdhomerun_channelscan.c",
        "libhdhomerun/hdhomerun_control.c",
        "libhdhomerun/hdhomerun_debug.c",
        "libhdhomerun/hdhomerun_device.c",
        "libhdhomerun/hdhomerun_device_selector.c",
        "libhdhomerun/hdhomerun_discover.c",
        "libhdhomerun/hdhomerun_pkt.c",
        "libhdhomerun/hdhomerun_sock.c",
        "libhdhomerun/hdhomerun_video.c"
      ],
      "include_dirs": ["libhdhomerun"],
      "defines": ["NAPI_VERSION=8"],
      # hdhomerun_sock_windows.c also finds the network interfaces
      "conditions": [
        ["OS=='win'", {
          "sources": [
            "libhdhomerun/hdhomerun_os_windows.c",
            "libhdhomerun/hdhomerun_sock_windows.c"
          ],
          "libraries": ["-lws2_32.lib", "-liphlpapi.lib", "-lbcrypt.lib"]
        }, {
          "sources": [
            "libhdhomerun/hdhomerun_os_posix.c",
            "libhdhomerun/hdhomerun_sock_posix.c"
          ]
        }],
        ["OS=='linux'", {
          "sources": ["libhdhomerun/hdhomerun_sock_netlink.c"],
          "libraries": ["-lpthread", "-lrt"]
        }],
        ["OS=='mac'", {
          "sources": ["libhdhomerun/hdhomerun_sock_getifaddrs.c"]
        }]
      ]
    }
  ]
}
