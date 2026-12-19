using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

namespace PhotoIDStudioLauncher
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string pythonw = Path.Combine(baseDir, ".venv", "Scripts", "pythonw.exe");
            string python = Path.Combine(baseDir, ".venv", "Scripts", "python.exe");
            string appPy = Path.Combine(baseDir, "app.py");

            if (!File.Exists(appPy))
            {
                MessageBox.Show("app.py bulunamadı: " + appPy, "PhotoID Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            string exe = File.Exists(pythonw) ? pythonw : (File.Exists(python) ? python : "pythonw.exe");
            string extraArgs = "";
            if (args != null && args.Length > 0 && File.Exists(args[0]))
            {
                extraArgs = " \"" + args[0].Replace("\"", "\\\"") + "\"";
            }

            var psi = new ProcessStartInfo
            {
                FileName = exe,
                Arguments = "\"" + appPy + "\"" + extraArgs,
                WorkingDirectory = baseDir,
                UseShellExecute = false,
                CreateNoWindow = true
            };

            try
            {
                Process.Start(psi);
            }
            catch (Exception ex)
            {
                MessageBox.Show("Uygulama başlatılamadı: " + ex.Message, "PhotoID Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }
}
