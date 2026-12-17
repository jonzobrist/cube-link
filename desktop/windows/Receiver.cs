using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO.Ports;
using System.Management;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Windows.Forms;

sealed class Receiver : Form {
    const string Title = "Cube Link STT";
    readonly ComboBox ports = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 210 };
    readonly Button refresh = new Button { Text = "Refresh", Width = 105 };
    readonly Button toggle = new Button { Text = "Start typing", Width = 330, Height = 38 };
    readonly Label status = new Label { Width = 345, Height = 56 };
    readonly Timer timer = new Timer { Interval = 45 };
    SerialPort serial;
    IntPtr target;
    string pending = "";
    DateTime heartbeat;

    [StructLayout(LayoutKind.Sequential)]
    struct Key {
        public ushort vk, scan;
        public uint flags, time;
        public UIntPtr extra;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Mouse {
        public int x, y;
        public uint data, flags, time;
        public UIntPtr extra;
    }
    [StructLayout(LayoutKind.Explicit)]
    struct Payload {
        [FieldOffset(0)] public Key key;
        [FieldOffset(0)] public Mouse mouse;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Input {
        public uint type;
        public Payload payload;
    }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll", SetLastError=true)]
    static extern uint SendInput(uint n, Input[] events, int size);

    static bool TypeText(string text) {
        foreach (int modifier in new int[] {16,17,18,91,92})
            if (GetAsyncKeyState(modifier) < 0) return false;
        var events = new List<Input>();
        if (text==null) {
            events.Add(new Input { type=1, payload=new Payload { key=new Key { vk=13 } } });
            events.Add(new Input { type=1, payload=new Payload { key=new Key { vk=13, flags=2 } } });
        } else foreach (char c in text)
            foreach (uint flags in new uint[] {4,6})
                events.Add(new Input { type=1, payload=new Payload { key=new Key { scan=c, flags=flags } } });
        return SendInput((uint)events.Count, events.ToArray(), Marshal.SizeOf(typeof(Input))) == events.Count;
    }

    Receiver() {
        Text = Title;
        Font = new Font("Segoe UI",10);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(382,255);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        var layout = new FlowLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(20) };
        layout.Controls.Add(new Label { Text = "Select your ESP32 USB display", Width=330, Height=30 });
        layout.Controls.Add(ports);
        layout.Controls.Add(refresh);
        layout.Controls.Add(toggle);
        layout.Controls.Add(status);
        layout.Controls.Add(new Label { Text="Stop before switching to a sensitive window.", Width=340, Height=30 });
        Controls.Add(layout);
        refresh.Click += delegate { Scan(); };
        toggle.Click += delegate {
            if (serial != null) { Stop("Stopped."); return; }
            try {
                serial = new SerialPort((string)ports.SelectedItem,115200);
                serial.WriteTimeout=500;
                serial.Open();
                serial.DiscardInBuffer();
                serial.DtrEnable=true;
                heartbeat=DateTime.MinValue;
                pending="";
                ports.Enabled=refresh.Enabled=false;
                toggle.Text="Stop typing";
                status.Text="Ready. Click in a document, then turn on the microphone on your phone.";
                timer.Start();
            } catch { Stop("Cannot open this port. Close other serial apps and refresh."); }
        };
        timer.Tick += delegate { Poll(); };
        FormClosing += delegate { Stop(""); };
        Shown += delegate { Scan(); };
    }

    void Scan() {
        ports.Items.Clear();
        try {
            using (var query=new ManagementObjectSearcher("SELECT Name,DeviceID FROM Win32_PnPEntity WHERE Name LIKE '%(COM%'"))
            using (var devices=query.Get())
                foreach (ManagementObject item in devices) {
                    if (!Convert.ToString(item["DeviceID"]).ToUpperInvariant().Contains(@"VID_303A&PID_1001")) continue;
                    var match=Regex.Match(Convert.ToString(item["Name"]),@"\((COM\d+)\)");
                    if (match.Success) ports.Items.Add(match.Groups[1].Value);
                }
        } catch { status.Text="Cannot list devices. Check Windows Management Instrumentation."; toggle.Enabled=false; return; }
        if (ports.Items.Count==1) ports.SelectedIndex=0;
        ports.SelectedIndexChanged -= Selected;
        ports.SelectedIndexChanged += Selected;
        Selected(null,null);
    }
    void Selected(object sender, EventArgs args) {
        toggle.Enabled=ports.SelectedIndex>=0;
        status.Text=ports.Items.Count==0 ? "Connect the cube with a USB data cable, then click Refresh." : "Choose only a trusted display.";
    }

    void Stop(string reason) {
        timer.Stop();
        if (serial!=null) { try { serial.Dispose(); } catch {} serial=null; }
        pending="";
        toggle.Text="Start typing";
        ports.Enabled=refresh.Enabled=true;
        status.Text=reason;
    }

    static string Phrase(string line) {
        var m=Regex.Match(line,@"\ACUBE_TEXT ([ -~]{1,480})\z");
        return m.Success ? m.Groups[1].Value : null;
    }
    void Poll() {
        try {
            if (DateTime.UtcNow>=heartbeat) {
                serial.Write("RE");
                heartbeat=DateTime.UtcNow.AddSeconds(1);
            }
            int count=Math.Min(serial.BytesToRead,2048);
            if (count==0) return;
            var data=new byte[count];
            int length=serial.Read(data,0,count);
            for(int i=0;i<length;i++) {
                if (pending.Length==0) target=GetForegroundWindow();
                if (data[i]!=10) {
                    if (pending.Length<512) pending+=(char)data[i];
                    continue;
                }
                bool enter=pending=="CUBE_ENTER";
                string text=Phrase(pending);
                pending="";
                if (!enter && text==null) continue;
                if (target==IntPtr.Zero || target==Handle || target!=GetForegroundWindow() || !TypeText(text)) {
                    Stop("Typing paused. Focus a normal document and release modifier keys before dictating.");
                    return;
                }
                status.Text="Phrase sent. Listening for the next phrase.";
            }
        } catch { Stop("USB connection lost. Reconnect the display and refresh."); }
    }

    [STAThread] static int Main(string[] args) {
        if (args.Length==1 && args[0]=="--test")
            return Phrase("CUBE_TEXT hello ")=="hello " && Phrase("CUBE_TEXT x\r")==null &&
                Phrase("CUBE_TEXT x\n")==null && Phrase("boot")==null &&
                Phrase("CUBE_TEXT "+new string('x',481))==null &&
                Marshal.SizeOf(typeof(Input))==(IntPtr.Size==8?40:28) ? 0 : 1;
        Application.EnableVisualStyles();
        Application.Run(new Receiver());
        return 0;
    }
}
