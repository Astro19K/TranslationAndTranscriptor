# deploy.ps1
# Run this script any time you update the XBlock code.
# It safely removes the old directory, copies fresh files, re-registers pip metadata, and restarts.

Write-Host "==> Removing old XBlock from containers..." -ForegroundColor Cyan
docker exec tutor_dev-lms-1 rm -rf /openedx/xblock-audio-transcript
docker exec tutor_dev-cms-1 rm -rf /openedx/xblock-audio-transcript

Write-Host "==> Copying fresh XBlock files..." -ForegroundColor Cyan
docker cp c:\Users\Andryu\openedx-platform-1\xblock-audio-transcript tutor_dev-lms-1:/openedx/xblock-audio-transcript
docker cp c:\Users\Andryu\openedx-platform-1\xblock-audio-transcript tutor_dev-cms-1:/openedx/xblock-audio-transcript

Write-Host "==> Re-registering XBlock with pip (prevents missing Advanced button)..." -ForegroundColor Cyan
docker exec tutor_dev-lms-1 pip install -e /openedx/xblock-audio-transcript
docker exec tutor_dev-cms-1 pip install -e /openedx/xblock-audio-transcript

Write-Host "==> Restarting containers..." -ForegroundColor Cyan
docker restart tutor_dev-lms-1 tutor_dev-cms-1

Write-Host "==> Done! Wait ~15 seconds, then refresh your browser." -ForegroundColor Green
Write-Host "    If the widget doesn't update: Studio > Edit block > Save > Publish" -ForegroundColor Yellow
