// Windows Core Audio metadata for Chromium's render sessions.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator {}
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Devices { void EnumAudioEndpoints(int flow,uint state,out DeviceList list); }
[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DeviceList { void GetCount(out uint n); void Item(uint n,out Device dev); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Device { void Activate(ref Guid iid,uint ctx,IntPtr options,[MarshalAs(UnmanagedType.Interface)] out Manager manager); }
[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Manager { void GetAudioSessionControl(); void GetSimpleAudioVolume(); void GetSessionEnumerator(out Sessions list); }
[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Sessions { void GetCount(out int n); void GetSession(int index,[MarshalAs(UnmanagedType.Interface)] out object session); }
[ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Control {
    void GetState(out int state);
    void GetDisplayName([MarshalAs(UnmanagedType.LPWStr)]out string name);
    void SetDisplayName([MarshalAs(UnmanagedType.LPWStr)]string name,ref Guid context);
    void GetIconPath([MarshalAs(UnmanagedType.LPWStr)]out string icon);
    void SetIconPath([MarshalAs(UnmanagedType.LPWStr)]string icon,ref Guid context);
    void GetGroupingParam(); void SetGroupingParam(); void Register(); void Unregister();
    void GetSessionIdentifier(); void GetSessionInstanceIdentifier(); void GetProcessId(out uint pid);
}
class AudioSession {
    [MTAThread] static int Main(string[] args){
        if(args.Length<2)return 1;
        var ids=new HashSet<uint>();uint pid;
        for(int i=1;i<args.Length;i++)if(UInt32.TryParse(args[i],out pid))ids.Add(pid);
        Guid managerId=typeof(Manager).GUID,context=Guid.Empty;
        try {
            DeviceList devices;((Devices)new Enumerator()).EnumAudioEndpoints(0,1,out devices);
            uint count;devices.GetCount(out count);
            for(uint d=0;d<count;d++)try{
                Device dev;devices.Item(d,out dev);
                Manager manager;dev.Activate(ref managerId,23,IntPtr.Zero,out manager);
                Sessions sessions;manager.GetSessionEnumerator(out sessions);
                int n;sessions.GetCount(out n);
                for(int i=0;i<n;i++)try{
                    object session;sessions.GetSession(i,out session);var control=(Control)session;
                    control.GetProcessId(out pid);if(!ids.Contains(pid))continue;
                    string name,icon;control.GetDisplayName(out name);control.GetIconPath(out icon);
                    if(name!="Doro Desktop")control.SetDisplayName("Doro Desktop",ref context);
                    if(icon!=args[0])control.SetIconPath(args[0],ref context);
                    Console.WriteLine(pid+" "+args[0]);
                }catch(COMException){}
            }catch(COMException){}
            return 0;
        }catch(COMException){return 1;}
    }
}

