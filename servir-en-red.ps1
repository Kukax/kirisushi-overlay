# Sirve la carpeta overlay por la red local, para abrir monitor.html desde el celular.
# Uso normal: doble click en abrir-en-movil.bat (que llama a este script).

$port = 8080

$ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' } |
    Select-Object -First 1 -ExpandProperty IPAddress

Write-Host ""
if ($ip) {
    Write-Host "Abri en el celular (misma Wi-Fi):  http://${ip}:${port}/monitor.html"
} else {
    Write-Host "No se encontro IP de red; proba con http://localhost:${port}/monitor.html"
}
Write-Host ""
Write-Host "Deja esta ventana abierta mientras streamea. Ctrl+C para detener."
Write-Host "Si Windows pregunta por el firewall, aceptar en red privada."
Write-Host ""

python -m http.server $port --bind 0.0.0.0 --directory $PSScriptRoot
