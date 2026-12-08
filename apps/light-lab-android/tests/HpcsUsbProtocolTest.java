import com.dtfgenetics.lightlab.HpcsUsbProtocol;
import java.io.*;
import java.nio.*;
import java.util.*;
public class HpcsUsbProtocolTest {
 static byte[] frame(){
  byte[] b=new byte[3000];ByteBuffer q=ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
  b[0]=(byte)0x8c;b[1]=0x13;b[2]=(byte)((b.length-4)>>8);b[3]=(byte)(b.length-4);
  System.arraycopy("HPCS-330P".getBytes(java.nio.charset.StandardCharsets.US_ASCII),0,b,4,9);
  q.putFloat(44,100);q.putFloat(100,500);q.putFloat(272,320);
  for(int i=0;i<451;i++)q.putFloat(308+4*i,10);
  q.putFloat(b.length-8,350);q.putFloat(b.length-4,800);return b;
 }
 static void check(boolean x,String m){if(!x)throw new AssertionError(m);}
 static class Fake implements HpcsUsbProtocol.Port{
  byte[] pending=new byte[0];int offset;List<Integer> sent=new ArrayList<>();boolean badModel,badFrame;
  public int read(byte[] dest,int timeout){int n=Math.min(17,Math.min(dest.length,pending.length-offset));System.arraycopy(pending,offset,dest,0,n);offset+=n;return n;}
  public void write(byte[] request,int timeout)throws IOException{
   int code=request[1]&255;sent.add(code);offset=0;
   switch(code){case 0:pending=new byte[16];if(!badModel)System.arraycopy("HPCS-330P".getBytes(),0,pending,2,9);break;
   case 14:check(request.length==3&&request[2]==2,"PC mode");pending=new byte[2];break;
   case 5:pending=new byte[7];break;case 3:pending=new byte[9];pending[3]=1;break;
   case 19:pending=frame();if(badFrame)pending[4]='X';break;case 37:pending=new byte[2];break;default:throw new IOException("unexpected command");}
   pending[0]=(byte)0x8c;pending[1]=(byte)code;
  }
 }
 public static void main(String[] args)throws Exception{
  Fake p=new Fake();byte[] b=new HpcsUsbProtocol(p,()->false).capture();
  check(p.sent.equals(Arrays.asList(0,14,5,3,19,37)),"command allowlist");
  HpcsUsbProtocol.Spectrum s=HpcsUsbProtocol.decode(b);check(s.nm.length==451&&s.irradiance[0]==.01&&s.ppfd==100,"conversion");
  p=new Fake();p.badModel=true;try{new HpcsUsbProtocol(p,()->false).capture();throw new AssertionError();}catch(IOException expected){}
  check(p.sent.equals(Arrays.asList(0)),"identity before commands");
  p=new Fake();p.badFrame=true;try{new HpcsUsbProtocol(p,()->false).capture();throw new AssertionError();}catch(IOException expected){}
  check(p.sent.get(p.sent.size()-1)==37,"cleanup on bad frame");
  p=new Fake();try{new HpcsUsbProtocol(p,()->true).capture();throw new AssertionError();}catch(IOException expected){}
  check(p.sent.isEmpty(),"cancel before write");
  try{HpcsUsbProtocol.decode(Arrays.copyOf(b,2999));throw new AssertionError();}catch(IOException expected){}
  System.out.println("USB protocol simulated acquisition and rejection tests passed");
 }
}
