package com.dtfgenetics.lightlab;
import android.content.Context;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** One private, atomic JSON file per session. No account or network required. */
final class SessionHistory {
    private final File directory;
    SessionHistory(Context c){this(c,"light-sessions");}
    SessionHistory(Context c,String name){if(!"light-sessions".equals(name)&&!"light-grids".equals(name)&&!"light-daily".equals(name))throw new IllegalArgumentException("Invalid history directory");directory=new File(c.getFilesDir(),name);}
    void saveSnapshot(String id,JSONObject record) throws Exception {
        if(!UUID.fromString(id).toString().equals(id))throw new IOException("Invalid snapshot ID");
        if(!directory.isDirectory()&&!directory.mkdirs())throw new IOException("Cannot create history");
        byte[] bytes=record.toString(2).getBytes(StandardCharsets.UTF_8);if(bytes.length>65536)throw new IOException("Oversized snapshot");
        android.util.AtomicFile file=new android.util.AtomicFile(new File(directory,id+".json"));
        FileOutputStream out=file.startWrite();try{out.write(bytes);file.finishWrite(out);}catch(Exception e){file.failWrite(out);throw e;}
    }
    void save(JSONObject record) throws Exception {
        if(!directory.isDirectory()&&!directory.mkdirs())throw new IOException("Cannot create history");
        String id=UUID.randomUUID().toString();File tmp=new File(directory,id+".tmp"),out=new File(directory,id+".json");
        try(FileOutputStream stream=new FileOutputStream(tmp)){stream.write(record.toString(2).getBytes(StandardCharsets.UTF_8));stream.getFD().sync();}
        if(!tmp.renameTo(out)){tmp.delete();throw new IOException("Cannot save history");}
    }
    File[] list(){
        File[] a=directory.listFiles((d,n)->n.endsWith(".json"));if(a==null)return new File[0];
        Arrays.sort(a,Comparator.comparingLong(File::lastModified).reversed().thenComparing(File::getName));return a;
    }
    JSONObject read(File f) throws Exception {
        if(!directory.equals(f.getParentFile())||!f.getName().endsWith(".json")||f.length()>65536)throw new IOException("Invalid session file");
        try(InputStream in=new android.util.AtomicFile(f).openRead();ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(out.size()+n>65536)throw new IOException("Oversized session");out.write(b,0,n);}
            return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
        }
    }
}
