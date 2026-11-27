// SPDX-License-Identifier: Apache-2.0
package org.missing_foss.alpineclock;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import me.jxl.kiosk.plugins.PluginHost;

/** Face: Automatic: the rule, the face it picks, the fade between faces and the widget tint. */
public final class NightTest {
    /** A host with the night commands, answering at once. */
    static class Host implements PluginHost {
        final List<String> subscribed = new ArrayList<>();
        final List<String> commands = new ArrayList<>();
        Map<String, Object> light = map("present", true, "lux", 20.0);
        Map<String, Object> appearance = map("view", null, "night", false);
        Map<String, Object> options;
        int publications;

        public void publishScreensaverAsset(String key, String title, String entry, Map<String, Object> data) {
            options = new HashMap<>(data);
            publications++;
        }
        public void subscribe(String event) { subscribed.add(event); }
        public void executeCommand(String command, Map<String, Object> arguments, CommandCallback callback) {
            commands.add(arguments.isEmpty() ? command : command + " " + arguments.get("color"));
            if (command.equals("getLightLevel")) callback.onResult(light != null, light, light != null ? null : "failed");
            else if (command.equals("getScreensaverAppearance")) callback.onResult(true, appearance, null);
            else callback.onResult(true, null, null);
        }
        public void showWindow(String title, String message, String buttonLabel) { throw new AssertionError("no window"); }
        public void hideWindow() {}
        public void log(String message) {}

        String lastTint() {
            for (int i = commands.size() - 1; i >= 0; i--) {
                if (commands.get(i).contains("ScreensaverTint")) return commands.get(i);
            }
            return null;
        }
    }

    /** An app from before the night commands: SDK defaults throw. */
    static final class OldHost implements PluginHost {
        Map<String, Object> options;
        public void publishScreensaverAsset(String key, String title, String entry, Map<String, Object> data) {
            options = new HashMap<>(data);
        }
        public void showWindow(String title, String message, String buttonLabel) {}
        public void hideWindow() {}
        public void log(String message) {}
    }

    static Map<String, Object> map(Object... pairs) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < pairs.length; i += 2) m.put((String) pairs[i], pairs[i + 1]);
        return m;
    }

    static int clock = 14 * 60;

    static Map<String, Object> automatic() {
        return map("face", "Automatic");
    }

    static void rule() {
        NightRule.Sensor on = NightRule.Sensor.PRESENT;
        NightRule light = NightRule.from(automatic());
        assert light.enabled && light.byLight && light.darkBelow == 5 : "Automatic: by the light sensor, 5 lux";
        assert light.from == 22 * 60 && light.to == 7 * 60 : "22:00 to 07:00 by default";
        assert light.night(on, 5.0, clock, false) && !light.night(on, 5.1, clock, false);
        assert light.night(on, 6.25, clock, true) && !light.night(on, 6.3, clock, true) : "the hysteresis";
        assert light.night(NightRule.Sensor.ABSENT, null, 23 * 60, false) : "no sensor: the time window";
        for (Object face : new Object[] {"Night", "Day", null}) {
            assert !NightRule.from(map("face", face)).night(on, 0.0, 23 * 60, true) : "a fixed face: no night rule";
        }
        NightRule window = NightRule.from(map("face", "Automatic", "nightBy", "Time window"));
        assert window.night(on, 500.0, 23 * 60, false) && !window.night(on, 0.0, 7 * 60, false);
    }

    static void faces() {
        assert "Day".equals(ClockOptions.from(automatic(), false).get("face")) : "Automatic by day: the Day face";
        assert "Night".equals(ClockOptions.from(automatic(), true).get("face")) : "Automatic at night: the Night face";
        assert "Day".equals(ClockOptions.from(map("face", "Day"), true).get("face")) : "Day stays Day";
        assert "Night".equals(ClockOptions.from(map("face", "Night"), false).get("face")) : "Night stays Night";
        assert "Night".equals(ClockOptions.from(new HashMap<>(), false).get("face")) : "no setting: Night, as before";
        assert "#9AA29D".equals(ClockOptions.nightWidgets(new HashMap<>())) : "the Night face's minor ink";
        assert "#112233".equals(ClockOptions.nightWidgets(map("nightWidgetColor", "#112233")));
        assert "#9AA29D".equals(ClockOptions.nightWidgets(map("nightWidgetColor", "red"))) : "a bad colour falls back";
    }

    static void plugin() {
        Host host = new Host();
        AlpineClockPlugin plugin = new AlpineClockPlugin(() -> clock, false);
        Map<String, Object> settings = automatic();
        plugin.start(host, settings);
        assert host.subscribed.contains("screensaver.view") && host.subscribed.contains("screensaver.appearance")
                && host.subscribed.contains("device.light") : host.subscribed;
        assert "Day".equals(host.options.get("face")) : "20 lux: the Day face";

        plugin.onEvent("ks.device.light", map("lux", 3.0));
        assert "Night".equals(host.options.get("face")) : "dark: the Night face";
        assert !host.options.containsKey("fadeFrom") : "off screen, no fade: the next showing wears the new face";
        assert host.lastTint() == null : "no tint while the screensaver is not on screen";

        plugin.onEvent("ks.screensaver.view", map("view", AlpineClockPlugin.VIEW));
        assert "setScreensaverTint #9AA29D".equals(host.lastTint()) : "on screen at night: the widgets in the face's grey";

        plugin.onEvent("ks.device.light", map("lux", 7.0));
        assert "Day".equals(host.options.get("face")) && "Night".equals(host.options.get("fadeFrom"))
                : "day on screen: the Day face, fading from the Night one";
        assert "clearScreensaverTint".equals(host.lastTint());

        int published = host.publications;
        plugin.onEvent("ks.device.light", map("lux", 6.0));
        assert host.publications == published : "6 lux by day: still day, nothing published";

        settings = automatic();
        settings.put("mountains", false);
        plugin.configure(settings);
        assert host.publications == published + 1 && !host.options.containsKey("fadeFrom")
                : "a settings change redraws at once, without a fade";

        plugin.onEvent("ks.device.light", map("lux", 1.0));
        assert "Night".equals(host.options.get("face")) && "Day".equals(host.options.get("fadeFrom"));
        published = host.publications;
        plugin.minute();
        assert host.publications == published : "the fade is not republished on its own";

        settings = map("face", "Day", "mountains", true);
        plugin.configure(settings);
        assert "Day".equals(host.options.get("face")) && !host.options.containsKey("fadeFrom")
                : "the face and another setting changed together: no fade";

        settings = map("face", "Night", "mountains", false);
        plugin.configure(settings);
        assert "clearScreensaverTint".equals(host.lastTint()) : "a fixed face: the widgets keep their own colours";
        plugin.onEvent("ks.device.light", map("lux", 500.0));
        assert "Night".equals(host.options.get("face")) : "a fixed Night face ignores the light";

        plugin.stop();
        published = host.publications;
        plugin.onEvent("ks.device.light", map("lux", 0.0));
        plugin.minute();
        assert host.publications == published : "nothing after stop";
    }

    static void hostNightIgnored() {
        // Kiosk Satellite's night is its Clock's alone: a night: true in the
        // appearance, even under this screensaver, doesn't bring the Night face.
        Host host = new Host();
        host.light = map("present", true, "lux", 300.0);
        host.appearance = map("view", AlpineClockPlugin.VIEW, "night", true);
        AlpineClockPlugin plugin = new AlpineClockPlugin(() -> clock, false);
        plugin.start(host, automatic());
        assert "Day".equals(host.options.get("face")) : "300 lux: the Day face, whatever the host says";
        plugin.onEvent("ks.device.light", map("lux", 2.0));
        assert "Night".equals(host.options.get("face")) : "the room goes dark: the Night face";
        plugin.stop();
    }

    static void withoutSensor() {
        Host host = new Host();
        host.light = map("present", false, "lux", null);
        clock = 23 * 60;
        AlpineClockPlugin plugin = new AlpineClockPlugin(() -> clock, false);
        plugin.start(host, automatic());
        assert "Night".equals(host.options.get("face")) : "no sensor, 23:00: night by the window";
        clock = 7 * 60;
        plugin.minute();
        assert "Day".equals(host.options.get("face")) : "07:00: day, at the minute's check";
        plugin.stop();

        OldHost old = new OldHost();
        clock = 23 * 60;
        plugin = new AlpineClockPlugin(() -> clock, false);
        plugin.start(old, automatic());
        assert "Night".equals(old.options.get("face")) : "without the host's commands, the window decides";
        plugin.stop();
        clock = 14 * 60;
    }

    public static void main(String[] args) {
        rule();
        faces();
        plugin();
        hostNightIgnored();
        withoutSensor();
        System.out.println("NightTest: ok");
    }
}
