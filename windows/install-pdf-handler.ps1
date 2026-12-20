# Optional Windows PowerShell 5.1 installer. Only run on the PC that opens PDFs.
param([string]$Server)
$ErrorActionPreference = 'Stop'
if (!$Server) { $Server = Read-Host 'Domus server hostname used for your Windows home share' }
if ($Server -cnotmatch '^[A-Za-z0-9][A-Za-z0-9.-]{0,251}[A-Za-z0-9]$') { throw 'Invalid hostname' }
$root = "\\$Server\home"
$key = 'HKCU:\Software\Classes\domus-pdf'
if (Test-Path $key) { throw 'A domus-pdf handler is already registered. No changes made.' }
$viewer = @($env:LOCALAPPDATA, $env:ProgramFiles, ${env:ProgramFiles(x86)}) |
    Where-Object { $_ } |
    ForEach-Object { Join-Path $_ 'SumatraPDF\SumatraPDF.exe' } |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
    Select-Object -First 1
if (!$viewer) { throw 'Install SumatraPDF first.' }
$confirm = Read-Host "Register domus-pdf links for this Windows user to open PDFs from $root with $viewer? Type YES"
if ($confirm -cne 'YES') { return }
$dir = Join-Path $env:LOCALAPPDATA 'Domus'
[void][System.IO.Directory]::CreateDirectory($dir)
$exe = Join-Path $dir 'DomusPdf.exe'
$code = @'
using System;
using System.IO;
using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;
class DomusPdf {
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int processId);
    [STAThread]
    static void Main(string[] args) {
        if (args.Length != 1 || args[0].Length > 8192) return;
        var m = Regex.Match(args[0], @"\Adomus-pdf://open/([A-Za-z0-9_-]+)\z");
        if (!m.Success) return;
        try {
            var encoded = m.Groups[1].Value.Replace('-', '+').Replace('_', '/');
            var relative = new UTF8Encoding(false, true).GetString(
                Convert.FromBase64String(encoded.PadRight((encoded.Length + 3) / 4 * 4, '=')));
            if (!relative.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase)) return;
            foreach (var part in relative.Split('/')) {
                if (part.Length == 0 || part.StartsWith(".") || part.EndsWith(".") || part.EndsWith(" ")
                    || part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) return;
            }
            string file = Path.Combine(@"__ROOT__", relative.Replace('/', Path.DirectorySeparatorChar));
            DialogResult answer;
            using (var owner = new Form { TopMost = true })  // otherwise the question can open behind the browser
                answer = MessageBox.Show(owner, "Open in SumatraPDF?\n\n" + file, "Domus", MessageBoxButtons.YesNo,
                                         MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
            if (answer != DialogResult.Yes) return;
            if (!File.Exists(file)) throw new IOException("PDF unavailable. Check the home share.");
            AllowSetForegroundWindow(-1);
            Process.Start(new ProcessStartInfo(@"__VIEWER__", "\"" + file + "\"") { UseShellExecute = false });
        } catch (Exception ex) { MessageBox.Show(ex.Message, "Domus"); }
    }
}
'@
$code = $code.Replace('__ROOT__', $root).Replace('__VIEWER__', $viewer.Replace('"','""'))
Add-Type -TypeDefinition $code -Language CSharp -ReferencedAssemblies 'System.dll','System.Windows.Forms.dll' -OutputAssembly $exe -OutputType WindowsApplication
[void](New-Item -Path $key -Value 'URL:Domus PDF')
[void](New-ItemProperty -Path $key -Name 'URL Protocol' -Value '' -PropertyType String)
[void](New-Item -Path "$key\shell\open\command" -Force -Value ('"' + $exe + '" "%1"'))
Write-Output 'Domus PDF handler registered for this user.'
