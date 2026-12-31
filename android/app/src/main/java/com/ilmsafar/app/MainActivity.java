package com.ilmsafar.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Largest text size the layouts are tested at, as a percentage of normal. */
    private static final int MAX_TEXT_ZOOM = 130;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        applyTextZoom();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyTextZoom(); // the player may have changed the phone's font size while the app was in the background
    }

    /** Follow the phone's font-size setting, up to MAX_TEXT_ZOOM, so very large settings can't break the game screens. */
    private void applyTextZoom() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        int zoom = Math.round(getResources().getConfiguration().fontScale * 100);
        getBridge().getWebView().getSettings().setTextZoom(Math.min(zoom, MAX_TEXT_ZOOM));
    }
}
