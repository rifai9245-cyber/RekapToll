package id.rekaptol.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import id.rekaptol.app.plugins.EMoneyNfcPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(EMoneyNfcPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
