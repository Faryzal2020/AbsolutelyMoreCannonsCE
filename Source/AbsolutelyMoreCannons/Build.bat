@echo off
echo Building Absolutely More Cannons...

echo.
echo Building AMC.Loader...
dotnet build "%~dp0..\AMC.Loader\AMC.Loader.csproj" -c Release
if errorlevel 1 goto failed

echo.
echo Building AbsolutelyMoreCannons (CE payload)...
dotnet build "%~dp0AbsolutelyMoreCannons.csproj" -c Release -p:Backend=CE
if errorlevel 1 goto failed

echo.
echo Building AbsolutelyMoreCannons (Standalone payload)...
dotnet build "%~dp0AbsolutelyMoreCannons.csproj" -c Release -p:Backend=Standalone
if errorlevel 1 goto failed

echo.
echo Checking AMC.Loader.dll references...
dotnet run --project "%~dp0..\Tools\AmcBuildTools" -- check-refs "%~dp0..\..\Assemblies\AMC.Loader.dll" --forbid CombatExtended --forbid AbsolutelyMoreCannons --forbid 0Harmony
if errorlevel 1 goto failed

echo.
echo Checking the Standalone payload references...
dotnet run --project "%~dp0..\Tools\AmcBuildTools" -- check-refs "%~dp0..\..\Payload\Standalone\AbsolutelyMoreCannons.dll" --forbid CombatExtended --forbid UnityEngine.CoreModule
if errorlevel 1 goto failed

echo.
echo Build successful! AMC.Loader.dll is in the Assemblies folder and AbsolutelyMoreCannons.dll is in Payload\CE and Payload\Standalone.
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
