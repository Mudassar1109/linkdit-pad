; TypoDocs — Windows .ldp file association installer hooks.
;
; The installer registers the .ldp document class through Tauri's bundle
; configuration. Never delete Explorer's per-user UserChoice key: that key
; represents an explicit Windows user preference and should not be silently
; overridden during install or uninstall.

!macro NSIS_HOOK_PREINSTALL
!macroend

!macro NSIS_HOOK_POSTINSTALL
!macroend

!macro NSIS_HOOK_PREUNINSTALL
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
!macroend
