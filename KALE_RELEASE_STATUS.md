# Release status
#24 3cf30d6: 89 tests, mobile browser and post-merge CI 50069848836 successful; Render live dep-dchul5nlk1mc7393jgu0. #22 Android and #23 iOS simulator successful; their builds predate #24. Candidate expands native CI triggers and frame/plane checks; verification pending.

## 2026-12-18 verified progression
- #30 merged 204e9c3331c60fffbadc8850212f155c1c64ed1d; 105 local unit checks, web/Android/iOS CI success; deploy dep-dcii0j7b9u1s73daaqn0 verified live at the time.
- #31 merged 050d168df74f1be574edf505ed08db1802aefe98; 108 local checks, all CI successful; deploy dep-dcii24jl550s73aue8c0 verified live and commit manifest matched.
- #32 merged 072aadf64fedb477bfbf005022e5b7886bc338d9; web and both native CI success before and after merge; dep-dcii32ajnfac738foq1g live at verification and manifest matched.
- #34 merged a44bbb45e8735074334089a6a8a8c37e8d76a241 after successful PR web, Android, iOS and dependency audit; deploy dep-dcii49m8bjmc738non8g initially building. Verify current status separately.
- #33 remains a candidate until combined CI succeeds; never infer live status from a PR commit.
