@echo off
setlocal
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
rem The game's reference assemblies and Harmony come from the packages the payload build just restored.
set "AMC_NUGET_ROOT="
set "AMC_KRAFS_VERSION="
set "AMC_HARMONY_VERSION="
for /f "usebackq delims=" %%i in (`dotnet msbuild "%~dp0AbsolutelyMoreCannons.csproj" "-p:Backend=Standalone" -getProperty:NuGetPackageRoot`) do set "AMC_NUGET_ROOT=%%i"
for /f "usebackq delims=" %%i in (`dotnet msbuild "%~dp0AbsolutelyMoreCannons.csproj" "-p:Backend=Standalone" -getProperty:KrafsRefVersion`) do set "AMC_KRAFS_VERSION=%%i"
for /f "usebackq delims=" %%i in (`dotnet msbuild "%~dp0AbsolutelyMoreCannons.csproj" "-p:Backend=Standalone" -getProperty:HarmonyRefVersion`) do set "AMC_HARMONY_VERSION=%%i"
if not defined AMC_NUGET_ROOT (
    echo Could not read MSBuild property NuGetPackageRoot from AbsolutelyMoreCannons.csproj
    goto failed
)
if not defined AMC_KRAFS_VERSION (
    echo Could not read MSBuild property KrafsRefVersion from AbsolutelyMoreCannons.csproj
    goto failed
)
if not defined AMC_HARMONY_VERSION (
    echo Could not read MSBuild property HarmonyRefVersion from AbsolutelyMoreCannons.csproj
    goto failed
)
if "%AMC_NUGET_ROOT:~-1%"=="\" set "AMC_NUGET_ROOT=%AMC_NUGET_ROOT:~0,-1%"
set "AMC_GAME_REF_DIR=%AMC_NUGET_ROOT%\krafs.rimworld.ref\%AMC_KRAFS_VERSION%\ref\net10.0"
set "AMC_HARMONY_REF=%AMC_NUGET_ROOT%\lib.harmony\%AMC_HARMONY_VERSION%\lib\net10.0\0Harmony.dll"
set "AMC_STANDALONE_DLL=%~dp0..\..\Payload\Standalone\AbsolutelyMoreCannons.dll"

echo.
echo Checking the Standalone payload against AMC's XML...
dotnet run --project "%~dp0..\Tools\AmcBuildTools" -- check-xml-fields "%~dp0..\..\Common\Defs" "%AMC_STANDALONE_DLL%" "%AMC_GAME_REF_DIR%\Assembly-CSharp.dll"
if errorlevel 1 goto failed

echo.
echo Checking the Standalone payload against AMC's Standalone stand-in XML...
dotnet run --project "%~dp0..\Tools\AmcBuildTools" -- check-xml-fields "%~dp0..\..\Standalone\Defs" "%AMC_STANDALONE_DLL%" "%AMC_GAME_REF_DIR%\Assembly-CSharp.dll"
if errorlevel 1 goto failed

echo.
echo Checking the Standalone payload's types...
dotnet run --project "%~dp0..\Tools\AmcBuildTools" -- check-types "%AMC_STANDALONE_DLL%" "%AMC_GAME_REF_DIR%" "%AMC_HARMONY_REF%"
if errorlevel 1 goto failed

echo.
echo Checking the Standalone payload's Harmony attribute patches...
dotnet run --project "%~dp0..\Tools\AmcBuildTools" -- check-patches "%AMC_STANDALONE_DLL%" "%AMC_GAME_REF_DIR%" "%AMC_HARMONY_REF%"
if errorlevel 1 goto failed

echo.
echo Checking texture paths (no texture only Combat Extended provides)...
rem The base game's Core Defs: the RimWorld folder AMC sits in (Mods\<this mod>\..\..\Data\Core\Defs), or AMC_CORE_DEFS.
set "AMC_CORE_DEFS_DIR=%AMC_CORE_DEFS%"
if not defined AMC_CORE_DEFS_DIR set "AMC_CORE_DEFS_DIR=%~dp0..\..\..\..\Data\Core\Defs"
dotnet run --project "%~dp0..\Tools\AmcBuildTools" -- check-textures "%~dp0..\.." "%AMC_CORE_DEFS_DIR%"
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
