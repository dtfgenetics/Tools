import com.dtfgenetics.lightlab.HpcsUsbProtocol;
import java.nio.*;
import java.util.*;
import java.io.*;
public class HpcsUsbProtocolTest {
 static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
 static byte[] fixture(){
  byte[] b=new byte[308+451*4+8];b[0]=(byte)0x8c;b[1]=0x13;b[2]=(byte)((b.length-4)>>8);b[3]=(byte)(b.length-4);
  System.arraycopy("HPCS-330P".getBytes(java.nio.charset.StandardCharsets.US_ASCII),0,b,4,9);
  ByteBuffer f=ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);f.putFloat(44,100);f.putFloat(100,500);f.putFloat(272,320);
  for(int i=0;i<451;i++)f.putFloat(308+4*i,10);f.putFloat(b.length-8,350);f.putFloat(b.length-4,800);return b;
 }
 static final class Fake implements HpcsUsbProtocol.Transport {
  byte[] reply=new byte[0];int at;boolean wrong,badFrame,cancel;List<Integer> commands=new ArrayList<>();
  public void write(byte[] data,int timeout)throws IOException{
   int cmd=data[1]&255;commands.add(cmd);at=0;
   if(cmd==0x0e)check(data.length==3&&data[2]==2,"PC test mode");
   if(cmd==0){reply=new byte[16];System.arraycopy((wrong?"OTHER":"HPCS-330P").getBytes(java.nio.charset.StandardCharsets.US_ASCII),0,reply,2,wrong?5:9);}
   else if(cmd==0x0e||cmd==0x25)reply=new byte[2];
   else if(cmd==5)reply=new byte[7];
   else if(cmd==3){reply=new byte[9];reply[3]=1;}
   else if(cmd==0x13){reply=fixture();if(badFrame)reply[4]='X';}else throw new IOException("unexpected command");
   reply[0]=(byte)0x8c;reply[1]=(byte)cmd;
  }
  public int read(byte[] data,int timeout){int n=Math.min(37,reply.length-at);System.arraycopy(reply,at,data,0,n);at+=n;return n;}
  public boolean cancelled(){return cancel;}
 }
 public static void main(String[] args)throws Exception{
  HpcsUsbProtocol.Result r=HpcsUsbProtocol.decode(fixture());double expected=.01*(700.*700-400.*400)/2*1e-3/(6.62607015e-34*299792458*6.02214076e23);
  check(Math.abs(r.ppfd-expected)<1e-8,"photon math");check(r.eppfd>r.ppfd&&r.at(350)==.01&&r.reportedPPFD==100&&r.frameSha256.length()==64,"units and identity");
  byte[] bad=fixture();ByteBuffer.wrap(bad).order(ByteOrder.LITTLE_ENDIAN).putFloat(308,Float.NaN);
  try{HpcsUsbProtocol.decode(bad);throw new AssertionError("NaN accepted");}catch(IOException expectedError){}
  Fake f=new Fake();r=new HpcsUsbProtocol(f).measure();check(f.commands.equals(Arrays.asList(0,14,5,3,19,37)),"transient measurement only");
  f=new Fake();f.wrong=true;try{new HpcsUsbProtocol(f).measure();throw new AssertionError("wrong device");}catch(IOException expectedError){}
  check(f.commands.equals(Arrays.asList(0)),"no start or stop on wrong device");
  f=new Fake();f.badFrame=true;try{new HpcsUsbProtocol(f).measure();throw new AssertionError("bad frame accepted");}catch(IOException expectedError){}
  check(f.commands.get(f.commands.size()-1)==37,"stop on invalid frame");
  f=new Fake();f.cancel=true;try{new HpcsUsbProtocol(f).measure();throw new AssertionError("cancel ignored");}catch(IOException expectedError){}
  check(f.commands.isEmpty(),"cancel before any write");
  try{HpcsUsbProtocol.decode(Arrays.copyOf(fixture(),fixture().length-1));throw new AssertionError("truncated frame accepted");}catch(IOException expectedError){}
  System.out.println("Native HPCS USB protocol synthetic tests passed");
 }
}
