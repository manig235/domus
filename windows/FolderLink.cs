// Optional per-user Windows handler for Domus project folders.
// Build with csc /target:winexe /reference:System.Windows.Forms.dll FolderLink.cs
using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using Microsoft.Win32;

static class FolderLink {
    // The browser that launched us may hand over focus; pass it on so Explorer opens in front, not behind.
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int processId);
    const string Key = @"Software\Classes\domus-folder";
    const string Title = "Domus Explorer";

    [STAThread]
    static void Main(string[] args) {
        try {
            if (args.Length == 0) { Setup(); return; }
            if (args.Length != 1) return;
            string relative = Decode(args[0]);
            if (relative == null) return;
            using (var key = Registry.CurrentUser.OpenSubKey(Key)) {
                if (key == null) return;
                string host = key.GetValue("Server") as string;
                if (!ValidHost(host)) return;
                string path = @"\\" + host + @"\home";
                if (relative != ".") path = Path.Combine(path, relative.Replace('/', Path.DirectorySeparatorChar));
                if (!Directory.Exists(path)) throw new IOException("Folder unavailable. Check access to " + path);
                AllowSetForegroundWindow(-1);
                Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(
                    Environment.SpecialFolder.Windows), "explorer.exe"), "\"" + path + "\"") {UseShellExecute = false});
            }
        } catch (Exception error) {
            MessageBox.Show(error.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    static bool ValidHost(string host) {
        return host != null && Regex.IsMatch(host, @"\A[A-Za-z0-9][A-Za-z0-9.-]{0,251}[A-Za-z0-9]\z");
    }

    // URLs carry only a relative path. They cannot change the server, share or executable.
    internal static string Decode(string uri) {
        if (uri.Length > 8192) return null;
        var match = Regex.Match(uri, @"\Adomus-folder://open/([A-Za-z0-9_-]+)\z");
        if (!match.Success) return null;
        string encoded = match.Groups[1].Value.Replace('-', '+').Replace('_', '/');
        string relative = new UTF8Encoding(false, true).GetString(
            Convert.FromBase64String(encoded.PadRight((encoded.Length + 3) / 4 * 4, '=')));
        if (relative == ".") return relative;
        foreach (string part in relative.Split('/')) {
            if (part.Length == 0 || part == ".." || part.EndsWith(".") || part.EndsWith(" ") ||
                part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || part.Contains("\\") || part.Contains(":")) return null;
        }
        return relative;
    }

    static void Setup() {
        Application.EnableVisualStyles();
        using (var window = new Form {Text = Title, Width = 440, Height = 218,
                StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog,
                MaximizeBox = false, MinimizeBox = false}) {
            var heading = new Label {Left=16,Top=14,Width=390,Height=40,
                Text="Open Domus project folders in File Explorer. Enter the server name used for your Windows home share."};
            var server = new TextBox {Left=16,Top=56,Width=390};
            var note = new Label {Left=16,Top=86,Width=390,Height=35,
                Text="Registers domus-folder links for your Windows user only. Links can open folders under this server's home share."};
            var install = new Button {Left=255,Top=130,Width=151,Height=30,Text="Enable Explorer links",DialogResult=DialogResult.OK};
            var cancel = new Button {Left=158,Top=130,Width=88,Height=30,Text="Cancel",DialogResult=DialogResult.Cancel};
            window.Controls.AddRange(new Control[]{heading,server,note,install,cancel});
            window.CancelButton = cancel;
            if (window.ShowDialog() != DialogResult.OK) return;
            string host = server.Text.Trim();
            if (!ValidHost(host)) throw new IOException("Enter just the server hostname.");
            string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Domus");
            string exe = Path.Combine(dir, "DomusExplorer.exe");
            if (Registry.CurrentUser.OpenSubKey(Key) != null || File.Exists(exe))
                throw new IOException("Domus Explorer is already installed. No changes made.");
            Directory.CreateDirectory(dir);
            File.Copy(Application.ExecutablePath, exe);
            using (var key = Registry.CurrentUser.CreateSubKey(Key)) {
                key.SetValue("", "URL:Domus project folder");
                key.SetValue("URL Protocol", "");
                key.SetValue("Server", host);
                using (var command = key.CreateSubKey(@"shell\open\command"))
                    command.SetValue("", "\"" + exe + "\" \"%1\"");
            }
            MessageBox.Show("Click a project name in Domus to open its folder.", Title);
        }
    }
}
