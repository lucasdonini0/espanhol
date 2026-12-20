package io.github.lucasdonini0.chileno;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Keeps the API keys in the app's private settings, outside the web page's storage,
 * so they survive even if the page storage is cleared. Only this app can read them.
 */
@CapacitorPlugin(name = "Keys")
public class KeysPlugin extends Plugin {

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("chileno_keys", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void get(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("groq", prefs().getString("groq", ""));
        ret.put("githubToken", prefs().getString("githubToken", ""));
        call.resolve(ret);
    }

    @PluginMethod
    public void set(PluginCall call) {
        SharedPreferences.Editor e = prefs().edit();
        // An empty value never replaces a saved key
        String groq = call.getString("groq", "");
        String token = call.getString("githubToken", "");
        if (groq != null && !groq.isEmpty()) e.putString("groq", groq);
        if (token != null && !token.isEmpty()) e.putString("githubToken", token);
        e.commit();
        call.resolve();
    }
}
