# Makes Windows run the backup every day. Run once, in PowerShell:  .\scripts\schedule-backup.ps1
# Remove it again with:  Unregister-ScheduledTask -TaskName 'Departure backup'
$root = Split-Path $PSScriptRoot -Parent
$action = New-ScheduledTaskAction -Execute "$root\api\.venv\Scripts\python.exe" -Argument "scripts\backup.py" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At 13:00
# A missed run (computer off) happens at the next start.
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable
Register-ScheduledTask -TaskName 'Departure backup' -Action $action -Trigger $trigger -Settings $settings -Force
