#!/bin/bash
mkdir -p out; P=il.co.mti.tracking
adb install t.apk; adb logcat -c
adb shell am start -n $P/.MainActivity; sleep 25
adb exec-out screencap -p > out/1-start.png
adb shell uiautomator dump /sdcard/u.xml; adb pull /sdcard/u.xml out/ui.xml
XY="540 780" # the sign-in button on a 1080x2400 screen
echo "button: $XY"; [ -n "$XY" ] && adb shell input tap $XY; sleep 15
adb exec-out screencap -p > out/2-signin.png
adb shell input keyevent BACK; sleep 6; adb exec-out screencap -p > out/2b-after-back.png; adb shell am start -n $P/.MainActivity; sleep 4
adb shell svc wifi disable; adb shell svc data disable; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity; sleep 12
adb exec-out screencap -p > out/3-offline.png
adb logcat -d | grep -E "$P|AndroidRuntime|chromium|GetCredential|GoogleSignIn" | tail -300 > out/log.txt
exit 0
