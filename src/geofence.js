import { Capacitor } from "@capacitor/core";
import { BackgroundGeolocation } from "@capgo/background-geolocation";
import { LocalNotifications } from "@capacitor/local-notifications";

// ⚠️ بدّل الإحداثيات بإحداثيات القهوة متاعك
const CAFE = { lat: 35.7098907, lng: 10.0063629, radius: 150 };
const COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4 sa3at
let started = false;

export async function startGeofence() {
  if (!Capacitor.isNativePlatform() || started) return;
    started = true;
      try {
          await LocalNotifications.requestPermissions();
              await LocalNotifications.createChannel({
                    id: "welcome",
                          name: "Bienvenue",
                                importance: 5,
                                    });

                                        await BackgroundGeolocation.setupGeofencing({
                                              notifyOnEntry: true,
                                                    notifyOnExit: false,
                                                          backgroundLocation: true,
                                                              });
                                                                  await BackgroundGeolocation.addGeofence({
                                                                        identifier: "cafe",
                                                                              latitude: CAFE.lat,
                                                                                    longitude: CAFE.lng,
                                                                                          radius: CAFE.radius,
                                                                                              });

                                                                                                  await BackgroundGeolocation.addListener("geofenceTransition", async (e) => {
                                                                                                        if (!e.enter) return;
                                                                                                              const last = Number(localStorage.getItem("lastWelcome") || 0);
                                                                                                                    if (Date.now() - last < COOLDOWN_MS) return;
                                                                                                                          localStorage.setItem("lastWelcome", String(Date.now()));
                                                                                                                                await LocalNotifications.schedule({
                                                                                                                                        notifications: [
                                                                                                                                                  {
                                                                                                                                                              id: 1,
                                                                                                                                                                          channelId: "welcome",
                                                                                                                                                                                      title: "مرحبا بكم في مقهاكم",
                                                                                                                                                                                                  body: "مقهى بروكلين ترحب بضيوفها الكرام ❤️🥰",
                                                                                                                                                                                                            },
                                                                                                                                                                                                                    ],
                                                                                                                                                                                                                          });
                                                                                                                                                                                                                              });

                                                                                                                                                                                                                                  // يخلّي التطبيق حي في الخلفية
                                                                                                                                                                                                                                      await BackgroundGeolocation.start(
                                                                                                                                                                                                                                            {
                                                                                                                                                                                                                                                    backgroundTitle: "Café Brooklyn",
                                                                                                                                                                                                                                                            backgroundMessage: "Nعرفوك كي تقرب من القهوة",
                                                                                                                                                                                                                                                                    requestPermissions: true,
                                                                                                                                                                                                                                                                            distanceFilter: 50,
                                                                                                                                                                                                                                                                                  },
                                                                                                                                                                                                                                                                                        () => {}
                                                                                                                                                                                                                                                                                            );
                                                                                                                                                                                                                                                                                              } catch (err) {
                                                                                                                                                                                                                                                                                                  console.error("geofence error", err);
                                                                                                                                                                                                                                                                                                      started = false;
                                                                                                                                                                                                                                                                                                        }
                                                                                                                                                                                                                                                                                                        }