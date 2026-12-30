using System;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Text;

internal static class Bootstrap {
    static readonly byte[] Magic = Encoding.ASCII.GetBytes("LARKEPACK0000001");
    static string Hex(byte[] b) { return BitConverter.ToString(b).Replace("-", "").ToLowerInvariant(); }
    static string Quote(string s) {
        var b = new StringBuilder("\""); int slashes = 0;
        foreach (char c in s) {
            if (c == '\\') { slashes++; continue; }
            if (c == '"') { b.Append('\\', slashes * 2 + 1); b.Append(c); }
            else { b.Append('\\', slashes); b.Append(c); }
            slashes = 0;
        }
        b.Append('\\', slashes * 2); return b.Append('"').ToString();
    }
    static void CopyBytes(Stream input, Stream output, long count) {
        byte[] buf = new byte[1024 * 1024];
        while (count > 0) { int n = input.Read(buf, 0, (int)Math.Min(buf.Length, count)); if (n == 0) throw new EndOfStreamException(); output.Write(buf, 0, n); count -= n; }
    }
    static void Extract(string zip, string root) {
        string prefix = Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        using (var file = File.OpenRead(zip))
        using (var archive = new ZipArchive(file, ZipArchiveMode.Read)) {
            foreach (var e in archive.Entries) {
                string name = e.FullName.Replace('/', Path.DirectorySeparatorChar);
                if (String.IsNullOrEmpty(name) || name == "." + Path.DirectorySeparatorChar) continue;
                if (Path.IsPathRooted(name) || name.IndexOf(':') >= 0) throw new IOException("Invalid archive entry");
                string dest = Path.GetFullPath(Path.Combine(root, name));
                if (!dest.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) throw new IOException("Invalid archive path");
                if (name.EndsWith(Path.DirectorySeparatorChar.ToString())) { Directory.CreateDirectory(dest); continue; }
                Directory.CreateDirectory(Path.GetDirectoryName(dest));
                using (var src = e.Open()) using (var dst = new FileStream(dest, FileMode.CreateNew, FileAccess.Write)) src.CopyTo(dst);
            }
        }
    }
    [STAThread]
    static void Main(string[] args) {
        try {
            string self = Process.GetCurrentProcess().MainModule.FileName;
            string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LarkeLauncher");
            string hash; long length, start;
            using (var input = File.OpenRead(self))
            using (var reader = new BinaryReader(input)) {
                if (input.Length < 56) throw new IOException("Invalid launcher");
                input.Position = input.Length - 56;
                if (Hex(reader.ReadBytes(16)) != Hex(Magic)) throw new IOException("Invalid launcher");
                length = reader.ReadInt64(); byte[] digest = reader.ReadBytes(32); hash = Hex(digest);
                start = input.Length - 56 - length;
                if (length <= 0 || start < 1024 || digest.Length != 32) throw new IOException("Invalid launcher payload");
                string runtime = Path.Combine(home, "r", hash.Substring(0, 20));
                string marker = Path.Combine(runtime, ".ready");
                Directory.CreateDirectory(Path.GetDirectoryName(runtime));
                using (var mutex = new Mutex(false, "Local\\LarkeLauncher-" + hash.Substring(0, 20))) {
                    bool held = false;
                    try {
                        try { held = mutex.WaitOne(TimeSpan.FromMinutes(5)); } catch (AbandonedMutexException) { held = true; }
                        if (!held) throw new IOException("Extraction is busy");
                        bool ready = File.Exists(marker) && File.ReadAllText(marker) == hash && File.Exists(Path.Combine(runtime, "LarkeLauncher.exe"));
                        if (!ready) {
                            string temp = runtime + ".tmp-" + Process.GetCurrentProcess().Id;
                            if (Directory.Exists(temp)) Directory.Delete(temp, true);
                            Directory.CreateDirectory(temp);
                            try {
                                string zip = Path.Combine(temp, ".payload.zip");
                                input.Position = start;
                                using (var output = new FileStream(zip, FileMode.CreateNew, FileAccess.Write)) CopyBytes(input, output, length);
                                using (var sha = SHA256.Create()) using (var z = File.OpenRead(zip))
                                    if (Hex(sha.ComputeHash(z)) != hash) throw new IOException("Payload checksum mismatch");
                                Extract(zip, temp); File.Delete(zip);
                                if (!File.Exists(Path.Combine(temp, "LarkeLauncher.exe"))) throw new IOException("Launcher missing");
                                File.WriteAllText(Path.Combine(temp, ".ready"), hash);
                                if (Directory.Exists(runtime)) Directory.Delete(runtime, true);
                                Directory.Move(temp, runtime);
                            } finally { if (Directory.Exists(temp)) Directory.Delete(temp, true); }
                        }
                    } finally { if (held) mutex.ReleaseMutex(); }
                }
                var si = new ProcessStartInfo(Path.Combine(runtime, "LarkeLauncher.exe"));
                si.UseShellExecute = false; si.WorkingDirectory = runtime;
                if (String.IsNullOrEmpty(Environment.GetEnvironmentVariable("LARKE_DATA_DIR")))
                    si.EnvironmentVariables["LARKE_DATA_DIR"] = Path.Combine(home, "data");
                var quoted = new string[args.Length]; for (int i = 0; i < args.Length; i++) quoted[i] = Quote(args[i]);
                si.Arguments = String.Join(" ", quoted);
                Process.Start(si);
            }
        } catch (Exception e) {
            MessageBox.Show("Не удалось запустить LarkeLauncher.\n" + e.Message, "LarkeLauncher", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
