# Only run inside a newly created MariaDB test folder. No system certificate store.
$ErrorActionPreference = 'Stop'
$dir = (Get-Location).Path
if ((Split-Path -Leaf $dir) -notlike 'maria-*' -or (Test-Path -LiteralPath 'db.key') -or (Test-Path -LiteralPath 'db.pem')) {
    throw 'Isolated fixture folder required'
}
$rsa = [System.Security.Cryptography.RSA]::Create(2048)
try {
    $sha = [System.Security.Cryptography.HashAlgorithmName]::SHA256
    $padding = [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
    $request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=127.0.0.1', $rsa, $sha, $padding)
    $san = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $san.AddIpAddress([System.Net.IPAddress]::Loopback)
    $request.CertificateExtensions.Add($san.Build())
    $cert = $request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-1), [DateTimeOffset]::UtcNow.AddHours(1))
    try {
        [IO.File]::WriteAllText((Join-Path $dir 'db.key'),$rsa.ExportRSAPrivateKeyPem())
        [IO.File]::WriteAllText((Join-Path $dir 'db.pem'),$cert.ExportCertificatePem())
        $cert.GetCertHashString($sha)
    } finally { $cert.Dispose() }
} finally { $rsa.Dispose() }
