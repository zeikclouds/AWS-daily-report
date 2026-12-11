<#
.SYNOPSIS
  AWS DAILY REPORT — Zero-Dependency Local Network (LAN) Server
  Shares the web app and live synchronized data with any laptop or mobile
  on the same Wi-Fi / LAN using built-in Windows .NET + PowerShell.

.USAGE
  Double-click Start-LAN-Server.bat
  Or run: powershell -ExecutionPolicy Bypass -File .\start-lan-server.ps1 [-Port 8080]
#>
param(
  [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path

function Get-LanIPv4Addresses {
  $ips = New-Object System.Collections.Generic.List[string]
  try {
    $ifaces = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()
    foreach ($ni in $ifaces) {
      if ($ni.OperationalStatus -ne [System.Net.NetworkInformation.OperationalStatus]::Up) { continue }
      if ($ni.NetworkInterfaceType -eq [System.Net.NetworkInformation.NetworkInterfaceType]::Loopback) { continue }
      if ($ni.NetworkInterfaceType -eq [System.Net.NetworkInformation.NetworkInterfaceType]::Tunnel) { continue }
      $desc = ($ni.Description + " " + $ni.Name).ToLowerInvariant()
      if ($desc -match "virtualbox|vmware|hyper-v|vethernet|wsl|docker|tap-|zerotier|tailscale|loopback") { continue }
      $props = $ni.GetIPProperties()
      foreach ($ua in $props.UnicastAddresses) {
        if ($ua.Address.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork) {
          $ip = $ua.Address.ToString()
          if ($ip -notlike "127.*" -and $ip -notlike "169.254.*" -and -not $ips.Contains($ip)) {
            $ips.Add($ip)
          }
        }
      }
    }
  } catch {}

  # Fallback if all active adapters were filtered out
  if ($ips.Count -eq 0) {
    try {
      $hostEntry = [System.Net.Dns]::GetHostEntry([System.Net.Dns]::GetHostName())
      foreach ($addr in $hostEntry.AddressList) {
        if ($addr.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork) {
          $ip = $addr.ToString()
          if ($ip -notlike "127.*" -and $ip -notlike "169.254.*" -and -not $ips.Contains($ip)) {
            $ips.Add($ip)
          }
        }
      }
    } catch {}
  }
  return ,$ips.ToArray()
}

$serverCode = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

public class AwsLanHttpServer
{
    private readonly string _rootDir;
    private readonly string _dataFile;
    private readonly string _metaFile;
    private readonly string[] _lanUrls;
    private readonly string _hostName;
    private readonly int _port;
    private readonly object _stateLock = new object();
    private readonly object _presenceLock = new object();
    private readonly Dictionary<string, PresenceEntry> _presence = new Dictionary<string, PresenceEntry>(StringComparer.OrdinalIgnoreCase);
    private TcpListener _listener;
    private volatile bool _running;
    private long _version = 0;
    private string _updatedAt = "";

    private class PresenceEntry
    {
        public string SessionId;
        public string AccountId;
        public string Code;
        public string Name;
        public string RoleType;
        public string Device;
        public string CurrentView;
        public string ClientIp;
        public DateTime LastSeenUtc;
    }

    private static readonly Dictionary<string, string> MimeTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        { ".html", "text/html; charset=utf-8" },
        { ".htm",  "text/html; charset=utf-8" },
        { ".css",  "text/css; charset=utf-8" },
        { ".js",   "application/javascript; charset=utf-8" },
        { ".json", "application/json; charset=utf-8" },
        { ".svg",  "image/svg+xml" },
        { ".png",  "image/png" },
        { ".jpg",  "image/jpeg" },
        { ".jpeg", "image/jpeg" },
        { ".gif",  "image/gif" },
        { ".webp", "image/webp" },
        { ".ico",  "image/x-icon" },
        { ".txt",  "text/plain; charset=utf-8" },
        { ".csv",  "text/csv; charset=utf-8" },
        { ".md",   "text/markdown; charset=utf-8" }
    };

    private static readonly HashSet<string> BlockedExtensions = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        ".ps1", ".bat", ".cmd", ".vbs", ".exe", ".dll", ".config"
    };

    public AwsLanHttpServer(string rootDir, int port, string[] lanUrls, string hostName)
    {
        _rootDir = Path.GetFullPath(rootDir);
        _dataFile = Path.Combine(_rootDir, "shared-data.json");
        _metaFile = Path.Combine(_rootDir, "shared-data.meta");
        _port = port;
        _lanUrls = lanUrls ?? new string[0];
        _hostName = hostName ?? "";
        LoadMeta();
    }

    private void LoadMeta()
    {
        lock (_stateLock)
        {
            if (File.Exists(_metaFile))
            {
                try
                {
                    var parts = File.ReadAllText(_metaFile, Encoding.UTF8).Trim().Split('|');
                    long parsedVer;
                    if (parts.Length >= 1 && long.TryParse(parts[0], out parsedVer))
                    {
                        _version = parsedVer;
                    }
                    if (parts.Length >= 2)
                    {
                        _updatedAt = parts[1];
                    }
                }
                catch { }
            }
            if (File.Exists(_dataFile) && _version <= 0)
            {
                _version = 1;
                _updatedAt = File.GetLastWriteTimeUtc(_dataFile).ToString("o");
            }
        }
    }

    public void Start()
    {
        _listener = new TcpListener(IPAddress.Any, _port);
        _listener.Start();
        _running = true;

        Task.Run(() => AcceptLoop());
    }

    public void Stop()
    {
        _running = false;
        try { if (_listener != null) _listener.Stop(); } catch { }
    }

    private void AcceptLoop()
    {
        while (_running)
        {
            try
            {
                var client = _listener.AcceptTcpClient();
                Task.Run(() => HandleClient(client));
            }
            catch (SocketException)
            {
                if (!_running) break;
            }
            catch (ObjectDisposedException)
            {
                break;
            }
            catch { }
        }
    }

    private void HandleClient(TcpClient client)
    {
        using (client)
        {
            try
            {
                client.ReceiveTimeout = 15000;
                client.SendTimeout = 15000;
                using (var stream = client.GetStream())
                {
                    var req = ReadHttpRequest(stream);
                    if (req == null) return;

                    if (req.Method == "OPTIONS")
                    {
                        SendResponse(stream, 204, "No Content", "text/plain; charset=utf-8", new byte[0]);
                        return;
                    }

                    string path = req.Path;
                    string query = req.Query;
                    string clientIp = "";
                    try
                    {
                        var remoteEp = client.Client.RemoteEndPoint as IPEndPoint;
                        if (remoteEp != null) clientIp = remoteEp.Address.ToString();
                    }
                    catch { }

                    if (path == "/api/info" && req.Method == "GET")
                    {
                        HandleApiInfo(stream);
                        return;
                    }
                    if (path == "/api/state" && req.Method == "GET")
                    {
                        HandleApiGetState(stream, query);
                        return;
                    }
                    if (path == "/api/state" && req.Method == "POST")
                    {
                        HandleApiPostState(stream, req.Body);
                        return;
                    }
                    if (path == "/api/presence" && req.Method == "GET")
                    {
                        HandleApiGetPresence(stream);
                        return;
                    }
                    if (path == "/api/presence" && req.Method == "POST")
                    {
                        HandleApiPostPresence(stream, req.Body, clientIp);
                        return;
                    }
                    if (path == "/api/presence/logout" && req.Method == "POST")
                    {
                        HandleApiPresenceLogout(stream, req.Body);
                        return;
                    }
                    if (req.Method == "GET" || req.Method == "HEAD")
                    {
                        HandleStaticFile(stream, path, req.Method == "HEAD");
                        return;
                    }

                    SendJson(stream, 405, "Method Not Allowed", "{\"ok\":false,\"error\":\"Method not allowed\"}");
                }
            }
            catch { }
        }
    }

    private class SimpleRequest
    {
        public string Method;
        public string Path;
        public string Query;
        public Dictionary<string, string> Headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        public byte[] Body = new byte[0];
    }

    private SimpleRequest ReadHttpRequest(NetworkStream stream)
    {
        var headerBuf = new MemoryStream();
        var chunk = new byte[4096];
        int headerEndIndex = -1;
        int totalRead = 0;
        const int MaxHeaderSize = 65536;

        while (headerEndIndex < 0)
        {
            int n = stream.Read(chunk, 0, chunk.Length);
            if (n <= 0) return null;
            headerBuf.Write(chunk, 0, n);
            totalRead += n;
            if (totalRead > MaxHeaderSize) return null;

            byte[] arr = headerBuf.GetBuffer();
            int len = (int)headerBuf.Length;
            for (int i = Math.Max(0, len - n - 3); i <= len - 4; i++)
            {
                if (arr[i] == 13 && arr[i + 1] == 10 && arr[i + 2] == 13 && arr[i + 3] == 10)
                {
                    headerEndIndex = i + 4;
                    break;
                }
            }
        }

        byte[] allBytes = headerBuf.ToArray();
        string headerText = Encoding.ASCII.GetString(allBytes, 0, headerEndIndex);
        string[] lines = headerText.Split(new[] { "\r\n" }, StringSplitOptions.None);
        if (lines.Length == 0) return null;

        string[] reqParts = lines[0].Split(' ');
        if (reqParts.Length < 2) return null;

        var req = new SimpleRequest();
        req.Method = reqParts[0].Trim().ToUpperInvariant();
        string rawTarget = reqParts[1].Trim();
        int qIdx = rawTarget.IndexOf('?');
        string rawPath = qIdx >= 0 ? rawTarget.Substring(0, qIdx) : rawTarget;
        try { req.Path = Uri.UnescapeDataString(rawPath); } catch { req.Path = rawPath; }
        req.Query = qIdx >= 0 ? rawTarget.Substring(qIdx + 1) : "";

        for (int i = 1; i < lines.Length; i++)
        {
            if (string.IsNullOrEmpty(lines[i])) break;
            int colon = lines[i].IndexOf(':');
            if (colon > 0)
            {
                string k = lines[i].Substring(0, colon).Trim();
                string v = lines[i].Substring(colon + 1).Trim();
                req.Headers[k] = v;
            }
        }

        string expectVal;
        if (req.Headers.TryGetValue("Expect", out expectVal) &&
            expectVal.IndexOf("100-continue", StringComparison.OrdinalIgnoreCase) >= 0)
        {
            byte[] cont = Encoding.ASCII.GetBytes("HTTP/1.1 100 Continue\r\n\r\n");
            stream.Write(cont, 0, cont.Length);
            stream.Flush();
        }

        int contentLength = 0;
        string clVal;
        if (req.Headers.TryGetValue("Content-Length", out clVal))
        {
            int.TryParse(clVal, out contentLength);
        }

        const int MaxBodySize = 20 * 1024 * 1024; // 20 MB cap
        if (contentLength > MaxBodySize) return null;

        if (contentLength > 0)
        {
            byte[] body = new byte[contentLength];
            int already = Math.Min(allBytes.Length - headerEndIndex, contentLength);
            if (already > 0)
            {
                Buffer.BlockCopy(allBytes, headerEndIndex, body, 0, already);
            }
            int offset = already;
            while (offset < contentLength)
            {
                int n = stream.Read(body, offset, contentLength - offset);
                if (n <= 0) break;
                offset += n;
            }
            req.Body = body;
        }

        return req;
    }

    private static string JsonEscape(string s)
    {
        if (s == null) return "";
        var sb = new StringBuilder(s.Length + 8);
        foreach (char c in s)
        {
            switch (c)
            {
                case '\\': sb.Append("\\\\"); break;
                case '"': sb.Append("\\\""); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < 32) sb.AppendFormat("\\u{0:x4}", (int)c);
                    else sb.Append(c);
                    break;
            }
        }
        return sb.ToString();
    }

    private void HandleApiInfo(NetworkStream stream)
    {
        long ver;
        string upd;
        bool hasData;
        lock (_stateLock)
        {
            ver = _version;
            upd = _updatedAt;
            hasData = File.Exists(_dataFile);
        }

        var urlJson = new StringBuilder("[");
        for (int i = 0; i < _lanUrls.Length; i++)
        {
            if (i > 0) urlJson.Append(",");
            urlJson.Append("\"").Append(JsonEscape(_lanUrls[i])).Append("\"");
        }
        urlJson.Append("]");

        string json = "{" +
            "\"ok\":true," +
            "\"mode\":\"lan-server\"," +
            "\"port\":" + _port + "," +
            "\"hostName\":\"" + JsonEscape(_hostName) + "\"," +
            "\"localUrl\":\"http://localhost:" + _port + "\"," +
            "\"urls\":" + urlJson.ToString() + "," +
            "\"version\":" + ver + "," +
            "\"updatedAt\":\"" + JsonEscape(upd) + "\"," +
            "\"hasData\":" + (hasData ? "true" : "false") +
            "}";
        SendJson(stream, 200, "OK", json);
    }

    private long ParseSinceQuery(string query)
    {
        if (string.IsNullOrEmpty(query)) return -1;
        foreach (string part in query.Split('&'))
        {
            int eq = part.IndexOf('=');
            if (eq > 0 && part.Substring(0, eq).Equals("since", StringComparison.OrdinalIgnoreCase))
            {
                long val;
                if (long.TryParse(part.Substring(eq + 1), out val)) return val;
            }
        }
        return -1;
    }

    private void HandleApiGetState(NetworkStream stream, string query)
    {
        long since = ParseSinceQuery(query);
        long ver;
        string upd;
        string rawState = null;

        lock (_stateLock)
        {
            ver = _version;
            upd = _updatedAt;
            if (since >= 0 && since == ver)
            {
                SendJson(stream, 200, "OK",
                    "{\"ok\":true,\"unchanged\":true,\"version\":" + ver + ",\"updatedAt\":\"" + JsonEscape(upd) + "\"}");
                return;
            }
            if (File.Exists(_dataFile))
            {
                rawState = File.ReadAllText(_dataFile, Encoding.UTF8).Trim();
            }
        }

        if (string.IsNullOrEmpty(rawState))
        {
            SendJson(stream, 200, "OK",
                "{\"ok\":true,\"unchanged\":false,\"version\":0,\"updatedAt\":\"\",\"state\":null}");
            return;
        }

        string json = "{\"ok\":true,\"unchanged\":false,\"version\":" + ver +
            ",\"updatedAt\":\"" + JsonEscape(upd) + "\",\"state\":" + rawState + "}";
        SendJson(stream, 200, "OK", json);
    }

    private static void WriteFileSafe(string targetPath, string content)
    {
        string tmpPath = targetPath + ".tmp";
        var utf8NoBom = new UTF8Encoding(false);
        File.WriteAllText(tmpPath, content, utf8NoBom);
        try
        {
            if (File.Exists(targetPath))
            {
                File.Replace(tmpPath, targetPath, null);
            }
            else
            {
                File.Move(tmpPath, targetPath);
            }
        }
        catch
        {
            File.Copy(tmpPath, targetPath, true);
            try { File.Delete(tmpPath); } catch { }
        }
    }

    private void HandleApiPostState(NetworkStream stream, byte[] bodyBytes)
    {
        if (bodyBytes == null || bodyBytes.Length < 2)
        {
            SendJson(stream, 400, "Bad Request", "{\"ok\":false,\"error\":\"Empty state payload\"}");
            return;
        }

        string rawJson = Encoding.UTF8.GetString(bodyBytes).Trim();
        if (!rawJson.StartsWith("{") || !rawJson.EndsWith("}"))
        {
            SendJson(stream, 400, "Bad Request", "{\"ok\":false,\"error\":\"Payload must be a JSON object\"}");
            return;
        }

        long newVer;
        string newUpd = DateTime.UtcNow.ToString("o");

        lock (_stateLock)
        {
            _version += 1;
            _updatedAt = newUpd;
            newVer = _version;
            WriteFileSafe(_dataFile, rawJson);
            WriteFileSafe(_metaFile, newVer + "|" + newUpd);
        }

        SendJson(stream, 200, "OK",
            "{\"ok\":true,\"version\":" + newVer + ",\"updatedAt\":\"" + JsonEscape(newUpd) + "\"}");
    }

    private static string ExtractJsonString(string json, string key)
    {
        if (string.IsNullOrEmpty(json) || string.IsNullOrEmpty(key)) return "";
        string pattern = "\"" + key + "\"";
        int idx = json.IndexOf(pattern, StringComparison.OrdinalIgnoreCase);
        if (idx < 0) return "";
        int colon = json.IndexOf(':', idx + pattern.Length);
        if (colon < 0) return "";
        int p = colon + 1;
        while (p < json.Length && char.IsWhiteSpace(json[p])) p++;
        if (p >= json.Length || json[p] != '"') return "";
        p++;
        var sb = new StringBuilder();
        while (p < json.Length)
        {
            char c = json[p++];
            if (c == '\\' && p < json.Length)
            {
                char esc = json[p++];
                switch (esc)
                {
                    case '"': sb.Append('"'); break;
                    case '\\': sb.Append('\\'); break;
                    case '/': sb.Append('/'); break;
                    case 'n': sb.Append('\n'); break;
                    case 'r': sb.Append('\r'); break;
                    case 't': sb.Append('\t'); break;
                    default: sb.Append(esc); break;
                }
            }
            else if (c == '"')
            {
                break;
            }
            else
            {
                sb.Append(c);
            }
        }
        return sb.ToString();
    }

    private void PruneStalePresenceLocked()
    {
        var cutoff = DateTime.UtcNow.AddSeconds(-25);
        var toRemove = new List<string>();
        foreach (var kv in _presence)
        {
            if (kv.Value.LastSeenUtc < cutoff) toRemove.Add(kv.Key);
        }
        foreach (var k in toRemove) _presence.Remove(k);
    }

    private void HandleApiPostPresence(NetworkStream stream, byte[] bodyBytes, string clientIp)
    {
        string raw = bodyBytes != null && bodyBytes.Length > 0 ? Encoding.UTF8.GetString(bodyBytes) : "";
        string sessionId = ExtractJsonString(raw, "sessionId").Trim();
        string accountId = ExtractJsonString(raw, "accountId").Trim();
        string code = ExtractJsonString(raw, "code").Trim();
        string name = ExtractJsonString(raw, "name").Trim();
        string roleType = ExtractJsonString(raw, "roleType").Trim();
        string device = ExtractJsonString(raw, "device").Trim();
        string currentView = ExtractJsonString(raw, "currentView").Trim();

        if (string.IsNullOrEmpty(sessionId) || string.IsNullOrEmpty(code))
        {
            SendJson(stream, 400, "Bad Request", "{\"ok\":false,\"error\":\"Missing sessionId or code\"}");
            return;
        }

        int count;
        lock (_presenceLock)
        {
            PruneStalePresenceLocked();
            _presence[sessionId] = new PresenceEntry
            {
                SessionId = sessionId,
                AccountId = accountId,
                Code = code,
                Name = string.IsNullOrEmpty(name) ? code : name,
                RoleType = string.IsNullOrEmpty(roleType) ? "user" : roleType,
                Device = string.IsNullOrEmpty(device) ? "Browser" : device,
                CurrentView = string.IsNullOrEmpty(currentView) ? "Account Profile" : currentView,
                ClientIp = clientIp == "::1" ? "127.0.0.1" : (clientIp ?? ""),
                LastSeenUtc = DateTime.UtcNow
            };
            count = _presence.Count;
        }

        SendJson(stream, 200, "OK", "{\"ok\":true,\"onlineCount\":" + count + "}");
    }

    private void HandleApiPresenceLogout(NetworkStream stream, byte[] bodyBytes)
    {
        string raw = bodyBytes != null && bodyBytes.Length > 0 ? Encoding.UTF8.GetString(bodyBytes) : "";
        string sessionId = ExtractJsonString(raw, "sessionId").Trim();
        if (!string.IsNullOrEmpty(sessionId))
        {
            lock (_presenceLock)
            {
                _presence.Remove(sessionId);
                PruneStalePresenceLocked();
            }
        }
        SendJson(stream, 200, "OK", "{\"ok\":true}");
    }

    private void HandleApiGetPresence(NetworkStream stream)
    {
        var list = new List<PresenceEntry>();
        lock (_presenceLock)
        {
            PruneStalePresenceLocked();
            list.AddRange(_presence.Values);
        }
        list.Sort((a, b) => b.LastSeenUtc.CompareTo(a.LastSeenUtc));

        var sb = new StringBuilder();
        sb.Append("{\"ok\":true,\"serverTime\":\"").Append(JsonEscape(DateTime.UtcNow.ToString("o"))).Append("\",\"onlineCount\":").Append(list.Count).Append(",\"sessions\":[");
        for (int i = 0; i < list.Count; i++)
        {
            var e = list[i];
            if (i > 0) sb.Append(",");
            sb.Append("{");
            sb.Append("\"sessionId\":\"").Append(JsonEscape(e.SessionId)).Append("\",");
            sb.Append("\"accountId\":\"").Append(JsonEscape(e.AccountId)).Append("\",");
            sb.Append("\"code\":\"").Append(JsonEscape(e.Code)).Append("\",");
            sb.Append("\"name\":\"").Append(JsonEscape(e.Name)).Append("\",");
            sb.Append("\"roleType\":\"").Append(JsonEscape(e.RoleType)).Append("\",");
            sb.Append("\"device\":\"").Append(JsonEscape(e.Device)).Append("\",");
            sb.Append("\"currentView\":\"").Append(JsonEscape(e.CurrentView)).Append("\",");
            sb.Append("\"clientIp\":\"").Append(JsonEscape(e.ClientIp)).Append("\",");
            sb.Append("\"lastSeen\":\"").Append(JsonEscape(e.LastSeenUtc.ToString("o"))).Append("\"");
            sb.Append("}");
        }
        sb.Append("]}");
        SendJson(stream, 200, "OK", sb.ToString());
    }

    private void HandleStaticFile(NetworkStream stream, string urlPath, bool headOnly)
    {
        string rel = (urlPath ?? "/").TrimStart('/');
        if (string.IsNullOrEmpty(rel)) rel = "index.html";

        // Normalize and prevent directory traversal
        rel = rel.Replace('/', Path.DirectorySeparatorChar);
        string fullPath = Path.GetFullPath(Path.Combine(_rootDir, rel));

        if (!fullPath.StartsWith(_rootDir, StringComparison.OrdinalIgnoreCase))
        {
            SendResponse(stream, 403, "Forbidden", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Forbidden"));
            return;
        }

        string fileName = Path.GetFileName(fullPath);
        string ext = Path.GetExtension(fullPath);
        if (BlockedExtensions.Contains(ext) ||
            fileName.Equals("shared-data.json", StringComparison.OrdinalIgnoreCase) ||
            fileName.Equals("shared-data.meta", StringComparison.OrdinalIgnoreCase))
        {
            SendResponse(stream, 403, "Forbidden", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Forbidden"));
            return;
        }

        if (!File.Exists(fullPath))
        {
            SendResponse(stream, 404, "Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Not Found"));
            return;
        }

        string mime;
        if (!MimeTypes.TryGetValue(ext, out mime))
        {
            mime = "application/octet-stream";
        }

        byte[] content = headOnly ? new byte[0] : File.ReadAllBytes(fullPath);
        SendResponse(stream, 200, "OK", mime, content);
    }

    private void SendJson(NetworkStream stream, int code, string reason, string json)
    {
        SendResponse(stream, code, reason, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(json));
    }

    private void SendResponse(NetworkStream stream, int code, string reason, string contentType, byte[] body)
    {
        var sb = new StringBuilder();
        sb.Append("HTTP/1.1 ").Append(code).Append(' ').Append(reason).Append("\r\n");
        sb.Append("Content-Type: ").Append(contentType).Append("\r\n");
        sb.Append("Content-Length: ").Append(body.Length).Append("\r\n");
        sb.Append("Cache-Control: no-cache, no-store, must-revalidate\r\n");
        sb.Append("Pragma: no-cache\r\n");
        sb.Append("Access-Control-Allow-Origin: *\r\n");
        sb.Append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
        sb.Append("Access-Control-Allow-Headers: Content-Type\r\n");
        sb.Append("Connection: close\r\n\r\n");

        byte[] headerBytes = Encoding.ASCII.GetBytes(sb.ToString());
        stream.Write(headerBytes, 0, headerBytes.Length);
        if (body.Length > 0)
        {
            stream.Write(body, 0, body.Length);
        }
        stream.Flush();
    }
}
'@

if (-not ("AwsLanHttpServer" -as [type])) {
  Add-Type -TypeDefinition $serverCode -Language CSharp
}

$lanIps = Get-LanIPv4Addresses
$chosenPort = $Port
$server = $null

for ($attempt = 0; $attempt -lt 10; $attempt++) {
  $tryPort = $Port + $attempt
  $lanUrls = @($lanIps | ForEach-Object { "http://$($_):$tryPort" })
  try {
    $candidate = New-Object AwsLanHttpServer($RootDir, $tryPort, $lanUrls, $env:COMPUTERNAME)
    $candidate.Start()
    $server = $candidate
    $chosenPort = $tryPort
    break
  } catch {
    if ($attempt -eq 9) {
      Write-Host ""
      Write-Host "ERROR: Could not bind any port from $Port to $($Port + 9)." -ForegroundColor Red
      Write-Host $_.Exception.Message -ForegroundColor Red
      exit 1
    }
  }
}

$lanUrls = @($lanIps | ForEach-Object { "http://$($_):$chosenPort" })

Write-Host ""
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "  AWS DAILY REPORT — Local Network (LAN) Server Running!" -ForegroundColor Green
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  On THIS PC:" -ForegroundColor White
Write-Host "    http://localhost:$chosenPort" -ForegroundColor Yellow
Write-Host ""
Write-Host "  On ANY Laptop or Mobile (same Wi-Fi / LAN):" -ForegroundColor White
if ($lanUrls.Count -gt 0) {
  foreach ($u in $lanUrls) {
    Write-Host "    $u" -ForegroundColor Green
  }
} else {
  Write-Host "    (No active LAN IP detected yet — connect to Wi-Fi/Ethernet and check ipconfig)" -ForegroundColor Yellow
}
Write-Host ""
Write-Host "  Shared Data File:" -ForegroundColor Gray
Write-Host "    $(Join-Path $RootDir 'shared-data.json')" -ForegroundColor Gray
Write-Host ""
Write-Host "  TIP: If another device cannot connect, run Allow-LAN-Firewall.bat" -ForegroundColor DarkYellow
Write-Host "       once (as Administrator) to open port $chosenPort on Private Wi-Fi." -ForegroundColor DarkYellow
Write-Host ""
Write-Host "  Keep this window open while sharing. Press Ctrl+C to stop." -ForegroundColor Cyan
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host ""

try {
  while ($true) {
    Start-Sleep -Seconds 1
  }
} finally {
  if ($server) { $server.Stop() }
  Write-Host "Server stopped." -ForegroundColor Yellow
}
