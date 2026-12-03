@echo off
echo Building Absolutely More Cannons...

echo.
echo Building AMC.Loader...
dotnet build "%~dp0..\AMC.Loader\AMC.Loader.csproj" -c Release
if errorlevel 1 goto failed

echo.
echo Building Absolutely More Cannons - CE Version...
dotnet build "%~dp0Absolutely More Cannons - CE Version.csproj" -c Release
if errorlevel 1 goto failed

echo.
echo Checking AMC.Loader.dll references...
dotnet run --project "%~dp0..\Tools\AmcBuildTools" -- check-refs "%~dp0..\..\Assemblies\AMC.Loader.dll" --forbid CombatExtended --forbid AbsolutelyMoreCannons --forbid 0Harmony
if errorlevel 1 goto failed

echo.
echo Build successful! AMC.Loader.dll is in the Assemblies folder and AbsolutelyMoreCannons.dll is in Payload\CE.
goto done

:failed
echo.
echo Build failed! Check the error messages above.
echo.
pause
exit /b 1

:done
echo.
pause
