import com.dtfgenetics.lightlab.WebRuntimeSupport;
public final class WebRuntimeSupportTest {
    public static void main(String[] args) {
        for(String version:new String[]{null,"","unknown","83.0.4103.106","99.0.4844.88"})
            if(WebRuntimeSupport.supported(version))throw new AssertionError("Accepted unsupported engine: "+version);
        for(String version:new String[]{"100.0.4896.127","131.0.6778.200","145.0.1"})
            if(!WebRuntimeSupport.supported(version))throw new AssertionError("Rejected supported engine: "+version);
        System.out.println("Web runtime version boundaries passed");
    }
}
