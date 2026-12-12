@echo off
rem One-time setup: lets phones on the SAME local network reach the game on port 3000.
rem Right-click this file and choose "Run as administrator".
rem Only devices on your local network (LocalSubnet) are allowed, on any Wi-Fi type (home or public).
rem To undo later, in an admin PowerShell run:  Remove-NetFirewallRule -DisplayName "Party Prompts"
net session >nul 2>nul || (echo. & echo   Please right-click allow-firewall.bat and choose "Run as administrator". & echo. & pause & exit /b)
powershell -NoProfile -Command "Remove-NetFirewallRule -DisplayName 'Party Prompts' -ErrorAction SilentlyContinue; New-NetFirewallRule -DisplayName 'Party Prompts' -Direction Inbound -Protocol TCP -LocalPort 3000 -RemoteAddress LocalSubnet -Action Allow -Profile Any | Out-Null; if ($?) { Write-Host '  Done! Phones on the same Wi-Fi can now join.' } else { Write-Host '  Could not add the rule (this PC may be managed by an organization).' }"
echo.
pause
