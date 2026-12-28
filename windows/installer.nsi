; SPDX-License-Identifier: AGPL-3.0-or-later
; Copyright (C) 2026 Carol and Josh (jhdrummer3).
Unicode true
!include "MUI2.nsh"
Name "Combat Man"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Combat Man"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\CombatMan"
!define MUI_ICON "${SRC}/resources/app/icon.ico"
!insertmacro MUI_PAGE_LICENSE "${SRC}/LICENSE-COMBAT-MAN.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\CombatMan.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  ; The game was called Sona Knockout before 1.4.0: take away the old program and its shortcuts.
  ; Saves and settings (in AppData\Roaming\Sona Knockout) stay, and Combat Man uses them.
  Delete "$SMPROGRAMS\Sona Knockout.lnk"
  Delete "$DESKTOP\Sona Knockout.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Sona Knockout"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SonaKnockout"
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Combat Man.lnk" "$INSTDIR\CombatMan.exe" "" "$INSTDIR\resources\app\icon.ico"
  CreateShortcut "$DESKTOP\Combat Man.lnk" "$INSTDIR\CombatMan.exe" "" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "Combat Man"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Combat Man.lnk"
  Delete "$DESKTOP\Combat Man.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Combat Man"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd
