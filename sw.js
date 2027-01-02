/* Offline cache for 數碼怪獸對打機 — v127 (Ver.2-5 training targets, shot flip & POWER layout)
 * - Precaches every file index.html loads plus ALL device shells (WebP,
 *   ~2.4 MB), so any device works on an offline first launch.
 * - Precache requests bypass the HTTP cache (cache: 'reload'), so a new
 *   version never stores stale files from GitHub Pages' 10-minute cache.
 * - Lookups ignore query strings (?source=pwa, ?steps=…, ?egg=…).
 * - Navigations fall back to the cached app shell when the network fails,
 *   whatever the URL (start_url ./index.html, ./, or with a query).
 * - Only same-origin, non-redirected, 200 'basic' responses are cached.
 * - Old caches are deleted only after the new one is complete.
 */
var CACHE = 'digivice-v383'; // v383: dmc-godzilla restore Training Phase 1 p1_wave monster position to x=22 (clipped at right edge, idle0/idle1 at 2 Hz) per Bandai manual p.13 & real footage while keeping p1_intro at x=16; // v382: dmc-godzilla training & battle real-device alignment (Phase 1 waiting x=16, Phase 1 fail 750ms hit burst + 4000ms 8-beat idle0/angry + 541/542, Phase 2 <4-bar partial 750ms burst + 4000ms 541/542 reaction, official dmgz_mogera_hurt sprite replacing hand-drawn MOGERA_DEFEATED, post-training TRAIN icon sel=2, Training C-cancel encIdx advance & Power-Off encIdx reset, Random Encounter direct cutin_foe without WARNING, 4-corner defeat dark DMC 543 skulls, 3000ms CLEAR banner, Link Round 4 win dodge & loss shot cuts); // v381: dmc-godzilla copy DM1997 exact beats for evolution (9x500ms: old/new idle0 x6 then new idle0/idle1 x3, no sun/happy/attack), hatch (13x500ms = 6500ms: 2 rock, 6 shake, 3 split, 2 baby idle0/idle1 via device-local syncHatchFx using official dmgz egg/frag sprites), and walk (1 dot/500ms tick, 0.14 pre-step mid-screen turn, 0.16 even-tick 1s eat1 pause); // v380: dmc-godzilla replace self-drawn ANGRY_ICON on uncured MEDIC doses with 8x500ms (4000ms) official DMC 541/542 heal crosses at (24,0) with idle0/angry alternation and hidden skull, remove ANGRY_ICON, and move training-failure & low-mood gloom icon to (24,0); // v379: dmc-godzilla block sleep disturbance when asleep with lights off (B on FEED/TRAIN/BATTLE does nothing like DM1997; lit sleep still wakes 600s without setting state.lights=true; 08:00 auto lights-on unchanged); // v378: dmc-godzilla keep オンリョウ A-key volume preview local (do not call host.setSoundOn until B confirms or A+C toggles mute, discarding unconfirmed previews on mid-preview reload); // v377: dmc-godzilla persist brightnessLv ('digivice-dmgz-brightness', 1..5) and soundLv/lastNonZeroSoundLv ('digivice-dmgz-sound', 0..2) on B confirm & A+C mute, restore at init & resetUi() with syncBrightnessDom() and host sound reconciliation (A preview-only, C cancels without writing storage); // v376: dmc-godzilla align Settings アカルサ/オンリョウ B confirm & C cancel to Bandai manual pp.25-27 (B saves and returns to play/grave with sel=-1; C reverts without saving and returns to Settings menu; Settings menu C returns to play/grave with sel=-1); // v375: dmc-godzilla round 2 visual fixes (battle dodge idle1 facing away, clean encounter alert at col 16 idle0<->angry + red ! at (10,1), official DMC 125/126 WARNING & 127/128 CLEAR banners, remove evo/dying rgba washes, official 518/519 brightness boxes + integer page-1 ys, Godzilla-scoped full-screen brightness dimming, remove home G-Cell pip, official 556 folder 1000ms swap cutscene -> happy sun/egg, Raremon SHOT_UN_PAL aligned to POOP_DMC_PAL); // v374: dmc-godzilla training fixes: hide Phase 2 RED_BANG at 4 filled segments (p2_mash & 4-bar hold) and replace hand-drawn GLOOM_ICON with pixel-exact official DMC 541/542 2-frame 8x8 icon (#081c5a, 500ms alternation, 541 first) for both p1_fail and low-mood pose; // v373: dmc-godzilla replace 14 self-drawn BGs with official Humulos PNGs, add 5 new static Link DMC Ver.1-5 BGs (dmgz_bg_ver1..5.png) with legacy dm1997_v1..5 save migration, restore Training Phase 1 weapon x=0..10 rightward advance & p1_fail captured x, replace flat sun/skull with pixel-exact official DMC 540 (4-color) & 544 (9-entry) via drawPalSprite (removing DM20_SKULL_7X8 & SKULL_LOSE_COLOR), and alternate home injured skull 543/544 at 2 Hz; // v372: dmc-godzilla re-call empty hunger/strength every lossMin cycle, pause injury 6h / empty 12h / 10m call timers during sleep (w/ inSleepCycle resilience), stop Quest immediately on round injury or 15th-injury death, add Bandai p.14/16 Quest C cancel (except Boss win), and align lights-off full-width black middle band + visible Zz; // v371: dmc-godzilla add 15 official 96x96 backgrounds (G-Cell BG 2 lv1-4 day/dusk/night, Ocean Floor default, WarGreymon G-Erosion, Shobijin) wired into sprites/ui/engine/sw.js, and change age to +1 every 24h (86400s) post-hatch active time (nhoko); // v370: dmc-godzilla sync A+C mute shortcut (main screen w/ no icon selected) with オンリョウ soundLv (0 <-> remembered 1/2), lower WebAudio gain on soundLv=1 & silence motif on soundLv=0, align アカルサ B confirm-return to menu, document missing PNG BGs in cycleActiveBg; // v369: dmc-godzilla preserve linkBattles/linkWins/linkDmcBattles in hatchNext (matching SHARED_GZ), draw official egg/frag behind official foreground grave (no custom dots/G), and restrict grave re-hatch to A+B only (remove A+C mis-trigger); // v368: dmc-godzilla align Japanese 12h clock (0:00-11:59 AM/PM, default 0:00, unified SET blink), hardware SET keys (A=hour, B=min, C=confirm), and official-asset egg/frag hatch split animation (shake idle0 -> row-10 split shell -> newborn idle0, no custom dots/wash/sun); // v367: dmc-godzilla lock missed evolution (Stage IV/V/VI evoDueAt=Infinity, Stage IV/V post-timeout 5+ CM death via evoPendingDeathCheck, Stage VI/VI+ keep 48h rule, Stage I-III no lockout) & auto-wake poweredOff LCD on evolve/call/poop (not dying); // v366: dmc-godzilla align Sleep Zz to official DMC 8x8 sprites 535/536 (#081c5aff at (24,0)) & 537/538 (#3155adff at (20,4+beat)) via read-only blitItem + verbatim fallback; // v365: dmc-godzilla align Call & Care Mistakes (Random Encounter no longer lights CALL, 10-min timeout turns hunger/strength CALL off & sleep suppresses them, Stage I Botamon hatches at hunger=0/strength=0 lighting CALL until both >0 without Stage I CM/G-Cell penalty, add Godzilla DeviceAudio.callAlarm chime on false->true respecting soundLv/mute); // v364: dmc-godzilla MEDIC heal clears icon selection (sel=-1) on cured & uncured doses, annotate solid injured skull pending official 2nd-beat sprite (sleep injury-pause & sleep MEDIC-wake preserved pending dual-source confirmation); // v363: dmc-godzilla align Poop & Flush (2Hz official DMC 533/578 poop without mirroring, 1200ms official DMC 534 jagged wave sweep pushing frozen monster & snapshot poop leftward -> 3000ms single-sun happy); // v362: dmc-godzilla align Light/Cold Mode (2-step C back from コールド/イレカエ to デンキ/コールド w/ cursor on コールド, coldMode fridge prioritized above !lights dark screen/Zz, unfreeze cutscene FRIDGE_CLOSED 350ms -> FRIDGE_OPEN aligned at x=6 750ms -> idle 1600ms -> 3000ms single-sun happy); // v361: dmc-godzilla winRatio prioritizes lifetime wins/(wins+losses) over 1997 last15 per Humulos & nhoko consensus (age 24h/99 cap preserved pending dual-source confirmation); // v360: dmc-godzilla align Feeding (remove non-official small_pill on protein beats 4-6, add deduplicated chew beeps on beats 1/3/5 w/ DeviceAudio fallback, guard emptySince clear on protein feed when hunger===0, reset meatOverfeedCount on hunger drop & swapBackup restore); // v359: dmc-godzilla align Training (fixed left Anti-G weapon col x=2, timeout p1_fail skips stray shot -> 2000ms gloom, p2_intro 1500ms, full 4-bar keeps red ! until Cut 1, Cut 1 900ms + Cut 2 800ms + 750ms burst + 1150ms wreckage, clear sel=-1 on p2_result end & C cancel); // v358: dmc-godzilla align emotion/reaction animations (copy DM20_SUN_8X8 & DM20_SKULL_7X8, 3000ms 4-corner battle win/lose w/ no duplicate post-battle pose, 4000ms 8-beat refuse head-shake w/ startedAt flip & sel reset, 3000ms everyday single sun at (24,0), unified p1_fail gloom); // v357: dmc-godzilla align Quest/Link Battle rules & presentation (DP>0 check, remove charge/chargeBoost, effectivePower in Link, valid LINK_OPPONENTS, alternating hit/miss dodge rounds, single-page stage picker, 2.8s boss WARNING + red boss cut-in + slide-in + standing intros + BATTLE banner, defeat skull only when injured, no extra post-CLEAR happy pose, real-device attack pacing); // v355: dmc-godzilla light menu, dark lights-off screen, backup and sleep recovery; // v349: dmc-godzilla remove white wash from all menus; // v348: dmc-godzilla feeding audit (food menu no white wash, bone on meat beats 5-6; meat colour unchanged); // v343: dmc-godzilla Album (no index/total numbers, cycle only raised monsters, right black arrow per Bandai manual pp.10-11); // v342: dmc-godzilla long-press C Settings (2s hold, 3-row page 1 + デンゲン page 2, textless ハイケイ + arrow, 3-level オンリョウ speaker icon); // v341: dmc-godzilla G-cell meter 14-blue full state (112/232/354 boundary) + raised ticks [0,10,20,30]; // v340: align dmc-godzilla Status (6-page パラメーター age/hunger/strength/gcells/dp/win, 4-stage rolling 14-bar Gサイボウ meter with every-5-bars ticks [0,11,21,30], アルバム omitting name marquee with B toggling 32x16 Cut-in & A/C reset) and move ハイケイ into self-contained long-press C Settings menu (ハイケイ/アカルサ/オンリョウ) with zero changes to dm1997/dm20/core; // v339: align DM20 dual-pet eating to exact 4-bite even-open/odd-chomp cadence (yZW9JuqgDrk 00:37.50-00:49.75: t=0..1 idle0 drop, Bite 1 t=2 eat1 -> t=3 eat0 stays intact, Bites 2-4 t=4/6/8 eat1 open -> t=5/7/9 eat0 chomp shrink to _1/_2/bone or null, t=10 idle0 final hold; single DM20 5-beat & 1997 8-beat unchanged); // v338: fix DM20 dual-pet eating mouth open/close beat phase (yZW9JuqgDrk 00:37.50-00:49.75: t=0..2 idle0 drop, t=3 eat0 ready, even beats t=4,6,8 eat1 open holding food stage -> odd beats t=5,7,9 eat0 chomp shrinking food, t=10 idle0 final hold; single DM20 5-beat & 1997 8-beat unchanged); // v337: overhaul dmc-godzilla UI to authentic Japanese 32x16 dot-matrix LCD style (zero fillText/monospace/dark-blue panels; translucent light wash + pure-black pixel glyphs; clock H:MM SS AM/PM SET; status パラメーター/アルバム + 0才/5g + おなか/きんりょく/たいりょく/Gサイボウ blue-yellow-red 4-quarter meter + しょうりつ + scrolling nameJp for all 34 monsters; エサ/プロテイン + isolated Godzilla green monster meat; おん/おふ/コールド + Cold Mode pixel frost; Quest ステージ 1..F; transparent Two-Phase Training w/ red ! & 4 stacked charge units; Quest Boss WARNING yellow/black hazard banner & Stage CLEAR blue/black checkered banner); // v336: colorize all 19 formerly B/W DM20 Colosseum enemy bosses in js/sprites.js (Royal Knights & Seven Great Demon Lords: imperialdramon_pm, dukemon, magnamon, dynasmon, lordknightmon, ulforcevdramon, craniummon, sleipmon, duftmon, lucemon_fm, leviamon, beelzebumon, lilithmon, belphemon_rm, barbamon, demon, belialvamdemon, murmukusmon, deathmon) across all frames using official Pendulum COLOR / Digital Monster COLOR / Re:Digitize / Cyber Sleuth 16x16 color palettes with #0a0a0a outlines and exact 16x16 silhouette preservation; // v335: fix dmc-godzilla main loop wiring (remove early return skipping draw() in frameStep, exclude isDmgz() from shared 4s battleFx timer and 1997/DM20 train branches, include dmc-godzilla in 128x64 syncLcdBox, return evolved/died from DmgzEngine.tick(), add DmgzUI evo/dying animations + input lock + resetUi); // v334: add standalone Digital Monster COLOR Godzilla 70th Edition (family dmc-godzilla, strictly isolated from 1997 & DM20): 34 official 16x16 color monsters x 12 animation cells + 34 32x16 cut-ins sliced from Spriters Resource 628317.png packed into dmc-godzilla.pack, 2 pixel-art shells (WARGREYMON: "G" EROSION MODE COLOR & CLASSIC COLOR), 4-tier G-Cell meter & 96x96 backgrounds, 15% G-Cell Fragment drop/reincarnation, full 34-mon evolution tree, two-phase training (Anti-G Weapons + M.O.G.E.R.A.), 10 Quest Areas, and scheduled Random Encounters with Cut-in; // v333: align DM20 single protein symmetrically to 5 beats (2.5s, 2 bites: t=0 pill y=0 -> t=1 pill y=8 -> t=2..3 half_pill -> t=4 null) and add y=0 landed ready beat (t=2 idle0) to DM20 dual giant meat & protein (maxT=11, 5.5s: y=-8,-4,0 drop + 4 bites t=3..10 with odd eat1 / even eat0 holding same stage per bite); // v332: add 1997 Ver.1-5 3rd-stage meat sprites small_meat & small_meat_v2 (DMC 528) and align 1997 meat progression symmetrically with protein (t=0..1 meat -> t=2..3 half_meat -> t=4..5 small_meat -> t=6..7 empty_meat, keeping DM20 2-bite single meat unchanged); // v331: align DM20 single & dual feeding beats to real Ver.20th hardware (single meat 5 beats / 2.5s / 2 bites ending on empty_meat; single protein 3 beats / 1.5s / 1 bite pill->half_pill->null without small_pill; dual giant meat & protein symmetric 10 beats / maxT=10 with each bite holding the same food stage across eat1 & eat0); // v330: align 1997 Ver.1-5 feeding parity (include Ver.4 with Ver.2 for _v2 drumstick/round-pill sprites per nhoko 16-i.html, move 1997 feeding Digimon to x=10 beside left-edge food, extend 1997 eating to 8 beats / 4.0s with idle0 hold beat 7 so no 4th bite opens, and align small_pill_v2 flush to bottom-left cols 0..4); // v329: trim DM20 dual giant meat back to 12x16 at x=10 (zero overlap with 10-col pets), and align 1997 Ver.1-5 & DM20 single-pet feeding to exact 7-beat (t=0 drop y=0->8 + 3 bites) hardware flow (1997 food x=0 / mon x=16; DM20 food x=24 / mon x=8 verified on hu5ibonk64E 02:43; meat keeps bone at t=6; protein adds 3rd-stage small_pill / small_pill_v2 remnant at t=4..5 before vanishing at t=6); // v328: transcribe DM20 dual-feeding Giant Meat (14x16 at x=9 with exact marbling highlights & bone shreds) and Giant Protein Pill (10x16 at x=11 with curved seam, c7->c6 highlight & cracked/pellet bite stages) dot-for-dot from real Ver.20th screenshots in official DMC multi-tone color, and fix 4-bite cadence (bite 1 keeps food intact, bites 2-4 shrink; bone held on t=10 in idle0); // v327: fix DM20 dual-pet flush Stage 3 (beats 4-7) sun97 overlap by using clipped 12+8+12 framing (p0 at -4 exposing 0..11 facing right, p1 at 20 exposing 20..31 facing left, sun97 cleanly in 12..19 gap, verified on WbG8eJvZDfM); // v326: restore DM20 single-pet flush sun97 to top-right (24,1) matching _h0Dcx-s9ts / Sbq8Z8n5WvQ, and implement DM20 dual-pet 3-stage 8-beat flush celebration (WbG8eJvZDfM: beats 0-1 p0 solo + top-left sun (0,0), beats 2-3 p1 solo + top-right sun (24,0), beats 4-7 both pets 0..15/16..31 + center sun (12,0); single awake healthy pet degrades to solo cheer); // v325: refine DM20 dual-feeding to exact Ver.20th dot geometry (pets at x=-6/22 exposing 10 cols each, 12x16 full-height Giant Meat with 10-row meat body + persistent bare bone never eaten, 10x16 full-height Giant Pill with right-side red highlight at c8 and exact bitten silhouettes); // v324: fix DM20 single/dual flush cheer (pass 'flush' extra & FLUSH97_HAPPY_MS 4000ms with asleep/empty/injured guards, place DM20 single-flush sun97 at top-left (0,0)), align DM20 COPY happy duration to 2000ms (4 full beats without truncating 2nd sun), and sync v320 odd-beat comments; // v323: align DM20 dual-feeding visuals to real Ver.20th hardware (10x16 Giant Bone-in Meat with 4-bite hourglass/remnant/vertical-bone progression from 4GamerSP 360cYW7iJ4s, 8x16 Giant vertical capsule Protein pill with 3-bite cracked-top/bottom-cup progression from PatGOSQv1fg, 2-step top-edge clipped drop-in at y=-8 -> -4 -> 0); // v322: fix window.Dm20StatusJP -> window.Dm20StatusJp typo in blitResultMon so DM20 Tag Training scoreboard Botamon renders the exact DM20 Status Age-page Botamon instead of falling back to idle0; // v321: add DM20 Link Battle 20th Tag (2v2 mode isolation, partner card/Copymon stats, combined HP & rotation replay, Tag swap/3-stage win/dual loss UI, dual-pet stats & 5-battle Jogress) and OTHER (1997 cross-pairing, no-mash simplified rules, 1997 battle screen); // v320: fix 1997 Ver.1 training after & EMO97 beat phase (even beats 0,2,4,6 = idle0 + squares; odd beats 1,3,5,7 = happy+sun / angry+crosses, verified on ap9wKbcLuOs & 7_RtnpxCDwc) and note 8-beat 1997 B/W vs 4-beat COLOR V1T.after; // v319: align DM20 single/dual horned skull to steady non-blinking display (yokfVCqYmFM, TuYox9LDx_4), pause dual walk on injury, place 1-poop p1 skull at (24,0) above poop (24,8), fix dm20Heal per-slot aggregation & 4-case dual bandage heal animations (8-beat 4000ms), and guard dualEmoPose/refuse poop hiding & 32-col refuse layout; // v318: refine DM20 8x8 small star & unobstructed 16x16 large diagonal-X blast from 1600x1800 Wall-Break training videos (0ZjH4Sc_Rps, q5P3pWSyiTo) and apply 5-tone DMC fiery explosion palette to both; // v317: transcribe DM20_HIT_SPARK (7x7 hollow 4-point star) and DM20_BLAST_LARGE (16x16 jagged diagonal-X starburst) dot-for-dot from real Ver.20th 1080p HD videos (0ZjH4Sc_Rps, q5P3pWSyiTo, 3ZHCI8jMrDI); // v316: unify DM20 Wall-Break & Tag Colosseum explosions to monochrome Ver.20th 7x7 hollow diamond star <-> 16x16 hollow diagonal-X jagged burst (keeping ITEMS.hit untouched for non-DM20), and align DM20 Link Battle hit flash to Single Colosseum 400ms (2-beat) drawHitBurst -> hurt + blinking HP bar; // v315: sync DM20 single & dual-pet happy/angry/heal_more poses to 2 Hz poseBeatNow() (alternating happy/angry on even beats with sun97/crosses, idle0 on odd beats); // v314: DM20 Tag Colosseum partner swap airborne beats (steps 3/5/7) switch to tall idle0 aligned flush to LCD row 0 (y = -minY via monTopGapDots / monInkBox); // v313: unify DM20 Single/Tag Colosseum and Link battle results (2 Hz blinking happy+suns on win including Tag Stage 3, 2 Hz blinking hurt+Ver.20th horned skulls on loss replacing drawBattleGloom sweat drops and 1997 angry), and remove drawBattleFx -DOT hop; // v312: add official Japanese Katakana names (nameJp) for all 176 Digimon, complete Katakana dot-matrix font in lcd-kana.js, render Japanese names in DM20 status name box & drawTextFit, and fix status name marquee (smooth right-edge entry at 8 Hz / 125ms per col, brief 500ms loop gap, seamless wrap-around in drawTextFit); // v311: remove synthetic vertical shifts/hops on 1997 & DM20 (no shiftSleep/sick bob clipping row 15, no skull bob in drawMonAt, no happy/calling 1-dot hop; keep authentic 19 dm1997 official hurt/sick poses); // v310: fix DM20 dual-pet single/both injured skull positioning (0 poop: 12+8+12 stacked skulls at col 12 for both, col 8/24 for single; 1-2 poops: col 16; 3-4 poops: col 8) with zero pet or poop overlap; // v309: bottom-align album/profile sprite previews (koromon/coelamon/aegisdramon/dianamon), add runtime expression fallbacks when angry/refuse===idle0 or sick===hurt (both user PNGs and sprites.js), and upgrade DM20 single/dual sleep Z to 2 Hz sleepZ97_a/b sprites per sleeping pet clipped inside [0, leftPile); // v308: consume Copymon from stock after DM20 Jogress (NHOKO Ver.20th) and add 1997/DM20 device switcher in main egg picker so Ver.1-5 eggs can be started directly on DM20; // v307: DM20 Tag Training post-scoreboard winner solo happy+sun97 celebration at x=8 (no loser angry pose), and dual-pet right->left wrap scroll keeps poop fixed on right while panning pets inside [0, leftPile); // v306: DM20 C-scroll pans poop off with pet0 (32-dot pan when poop present), true leftward poop viewport shift for dual (x1+16<=leftPile) and single ([-8..0] at 3-4 poops), DM20 top-to-bottom food drop + 3-bite cadence (single & dual), DM20 Connect menu (BATTLE 20th/OTHER + COPY SEND/RECEIVE with BroadcastChannel/Firebase & 2-slot overwrite), and non-overlapping single/dual emotion effects (sun97 & parameterized drawTrainLoseBeats97) with poop; // v305: fix DM20 dual-pet poop walk bounds (never under poop, side-by-side 0..7/8..15 at 3-4 poops), single-world 16-dot C-scroll (no duplicate ? egg), unify vertical squash across all 15 DM20 eggs and fix 13-dot Dracomon & wide Luna squash bounds, separate DM20 right-slot grave STATUS (0g)/clock from ? egg, and restrict grave A+C new-egg to 1997 only (DM20 A+C stays mute); // v304: fix DM20 LCD egg picker special egg sprites (e.id/eggId), use eat1 open-mouth idle third expression, rewrite C-key scroll at 640ms with fixed LCD backdrop/grid (no ghosting) and pre-cycle view capture, 64-dot dual-room walk & poop viewport shift without pet overlap, and full 1-of-2 pet death animation/audio/grave flow; // v303: fix DM20 auto-sleep lights call resolution & blanket !lights guard, skip Tag training inter-round reactions before X VS Y scoreboard, shift single sick DM20 pet to x=-8 at 3-4 poops, simultaneous DM20 dual-pet eating, 1997/DM20 idle 3rd expression (eat0) + random mid-walk turns, peeking 2nd ? egg + C horizontal scroll + in-LCD egg picker; // v302: use Ver.20th horned skull97_v2 across all DM20 screens (single/dual injury, hit burst, Tag defeat), add blinking skulls + left-half dual squeeze + heal/flush sun97/angry beats in DM20 dual & single play views; // v301: rebuild 1997 & DM20 Japanese LCD kana font and exact hardware word bitmaps (エサ/プロテイン, シングル/タッグ, つづき/さいしょ, おん/おふ, おこす/ねかす, Album/Copy/Link) + align 2-row kana menu to rows 0/8; // v300: apply 1997 lower-right crescent egg shadow to all 10 DM20 Digitama sprites (all frames) and the "?" Digitama icon; // v299: DM20 wall training shows attack pose during "!" ready cue and returns to idle1 on mash start; // v298: keep DM20 ~5.65-dot icon size while pulling top & bottom 5-icon rows tighter inward (~1.8-2.3 LCD dots inset from both edges); // v297: exact 1:1 square DM20 screen opening (440x440) and 5.9-dot icon slots (5-5.5 dots visible ink) matching front-on Ver.20th Zubamon hardware photo; // v296: match DM20 screen opening height & 5-icon hardware inset/spacing (7% inset, 4.8x3.84 dots, 2.6-dot vertical gap) to real Ver.20th photo, and align Single Colosseum post-BATTLE/!/charge/hold poses (idle1 -> ! attack -> mash idle1 -> hold attack -> battle idle1); // v295: restore DM20 top/bottom icon size to ~5 LCD dots wide matching Ver.20th hardware while staying strictly inset inside LCD width with vertical breathing room; // v294: slightly shrink DM20 screen opening & LCD box, inset DM20 5-icon rows strictly inside LCD pixel grid width with vertical gap, fix DM20 C-cycle to left->both->right->left, add independent dual-pet walking/facing (grounded, no hop), "?" Digitama pixel egg icon, and single-feed hungry/0-strength partner peek; // v293: bump version & append ?v=CACHE on SW precache fetches to bypass GitHub Pages CDN stale edge cache; // v292: DM20 Tag Colosseum post-BATTLE 3x500ms beats (8 idle1/attack -> 12 attack/idle1 -> 16 idle1 -> ! attack) matching hardware video, plus boot-time waiting SW activation & Settings version/update button; // v291: DM20 Tag Colosseum post-BATTLE beat 2 (x=16) returns leader to idle1 before ! attack flash; // v290: DM20 Single pre-BATTLE idle1->attack & BATTLE_BANNER_97, Tag training standoff-spaced entrance slide & Age-page Botamon scoreboard, 6x7 right-pointing arrow in 1997/DM20 feed & lights menus, Colosseum fighter/partner selection works from single-pet C-view, DM20 grounded happy pose, Tag post-banner/!/6-4-2 1.5x trapezoid/lock-flash/mash/hold poses & no 0-press ground bar, 12+8+12 Tag win/loss dual layout with center suns & right-aligned 7-wide skulls, and DM20 poop attack using ground poop palette; // v289: official DM20 Tag battle formula (30 HP 3/4/6/8/12 scale for both self & CPU, live active partner power/attribute +32, partner 99g/hunger strength block), 6x7 right-pointing Colosseum pick arrow, and Tag pre-battle idle1/attack leader-partner pose alternation; // v288: DM20 Colosseum idle1 stance, exact 6-step attack wind-up, 2-dot dodge trigger + 4-step back-hop + 4-step idle0/idle1 walk return, Tag 8-step partner swap with 3 hops, Single post-hit seamless idle1 transition, and full 32-col Single gridded HP bar (3-wide rightmost 10th box); // v287: DM20 Single & Tag Colosseum hardware timing & visual parity (ignore A during !, 10-box gridded Single HP bar, Single white/dark jagged burst + hurt, y=0 single shots, 16-dot/800ms 50ms/dot projectile speed, Single left/right intro & 4s victory); // v286: DM20 Colosseum full hardware UI & animation parity (5x5 pick diamond, 4-stage pre-battle intro, inverted spiky BATTLE banner, x=0 bang + 5-wide chevrons + x=6 power bar w/ base, slide-in/wind-up, incoming HP bar, 4-beat spark/burst hit, back-hop/forward dodge, 32-col HP bar, 3-stage Tag sun celebration); // v285: DM20 A/B/C button parity with 1997 (icon wrap to idle, status A paging, A+C mute, clock SET C stay, meal/emotion/battle/train skips, action lock, 60s idle, grave menu); // v284: official Ver.20th Single Colosseum 100-round roster + 19 Enemy Digimon bosses, 5-round + 6th tie-breaker battle with draw, explicit single shot ranks; // v283: refine 39 DM20 custom expression/bed-sleep sprites, import official Pendulum Color 2 Pukamon, and fix Examon attack/eat0/palette against DM20 Artbook; // v282: DM20 Colosseum charge/tag/result/dodge parity with Ver.20th hardware, HP bar paper mask, BATTLE banner before !; // v281: Color extras on 1997 use official Color conditions; original 1997 routes keep their own gates; // v280: keep original 1997 routes and add Color extras as choices when both match; // v279: Digital Monster Color extra evolutions merged separately onto 1997 Ver.1–5; // v278: DM20 wall blast starts at the 4-dot mark and only shot pixels inside the 16x16 vanish; // v277: DM20 wall waves stay 3 dots apart, later waves eat into the 16x16, and eight blasts last until wave 4 vanishes; // v276: DM20 wall launch shot appears 1 dot left of the Digimon attack pose; // v275: DM20 first wall wave triggers the small blast 4 dots right of the wall; // v274: DM20 wall shots slide in from the right, single shots match the pair-top height, and four small/large blast groups sync to each wave hit; // v273: DM20 wall launch and four incoming waves follow the none / weak / mid / strong shot chart; // v272: DM20 refuse head-shake hides the injury skull and other status marks; // v271: DM20 injured Digimon refuse food, training, Colosseum, and link battles; // v270: DM20 wall result holds the damaged wall 3 s after the blast; // v269: DM20 wall / charge mash holds the Digimon still on idle1; // v268: DM20 wall stages use the 1997 complete / broken wall, with coloured leftover dots; // v267: DM20 4-tier wall keeps the original complete bricks and 1997 broken-wall tones; // v266: DM20 wall launch hops back 4 dots, slides home, then fires; // v265: DM20 wall mash uses the 8x8 "!", 6/4 stacked charge units, and B/W 4-tier brick damage; // v252: DM20 Colosseum selection order follows Japanese hardware (kind -> pick picture -> Tag partner なかま -> つづき/さいしょ); // v242: DM20 charge screens put your Digimon on the right with the meters on the left (tag charge: stacked chevrons, real-device video), two-pet feeding plays each fed pet's own meal in the DM20 feeding layout (no overlap, no shared bone), two-pet flush keeps the pets left of the piles and washes the piles down as on the single view (no 1997 sideways wave); v241: DM20 tag fixes - tag charge and tag battle one Digimon per cell (no overlap, nothing off the glass, teams take turns), tag training low hit burst inside the glass, tag training presses ignored mid-round, tag attack effect by rank (3/4/6/8/12 = Weak/Strong/Double Weak/Double Strong/Critical), no invented tag damage rows, Strength bonus added once; v240: restore the 120 files accidentally deleted in 831fa85 (DM20 tag layout change kept); v233: Eric markup - Botamon 2-row base + darkest = text black + more saturated blues, scale outline = text black, needle = mouth colour, status digits / % in one solid text black (DM20 + 1997); v231: DM20 status colours from Eric's real-device photos (Botamon icon, scale, red / cyan hearts) and the 1997 status pages now draw the DM20 pages (才/g, おなか, きんりょく, たいりょく meter, しょうりつ); v230 + Eric's 0a5e10b meter; v230: DM20 Japanese status pages rebuilt dot for dot from Eric's real Ver.20th video (name box, age / weight, おなか, きんりょく, どりょく, たいりょく meter, しょうりつ S and T) + Eric's 0ae9e23 / a8b16e9 updates; v229 v229 (cache only past Eric's 59b35c7 v228 bar fix): hatch without dark flash or crack (DM20 = 1997), DM20 one clean picture under an open shell panel at the pre-v187 larger size, Ver.2-5 training shot at the battle single-shot height, 1997 grave flush sweeps the grave (no sun), DM20 piles never over the Digimon, DM20 pages in Japanese (NHOKO), no DM20 view corner dot; v227: hatch sequence (crack, shake, LCD flash, split shell) on 1997 + DM20, DM20 egg backgrounds (dusk / night), egg menu lock on DM20, 1997 grave menu, DM20 trophy / book icons, DM20 Japanese menus, 1997 Power header + Ver.2 / Ver.5 meter; v226: DM20 menu icons Colosseum / Album / Connect shown (CSS), Call icon = the 1997 one, DM20 trains from Baby I; v225: 1997 sleep flush - the Z slides away with the wave like the Digimon and piles; v224: DM20 Phase 2C - Colosseum Single / Tag 100 rounds (Start / Continue), S / T record (cap 999), 4-tab Album (DIGI / COPY / REC / NAME), Tamer Name, Copymon stock of 2, Jogress after 5 Tag battles together.
// v222: v222: DM20 Phase 2A — 10-icon face (Colosseum / Album / Connect), per-need 10 min calls, WTW-S poop table +/-15 %, DP +10/h asleep, effort on win and loss
var APP_SHELL = './index.html';
var ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/evolution-data.js',
  './js/evolution.js',
  './js/sprites.js',
  './js/sprites-pack.js',
  './js/user-sprites.js',
  './assets/user-sprites/manifest.json',
  './assets/user-sprites/revision.json',
  './assets/user-sprites/dm1997.pack',
  './assets/user-sprites/dmc-godzilla-rev.json',
  './assets/user-sprites/dmc-godzilla.pack',
  './js/items.js',
  './js/attack-dots.js',
  './js/lcd-kana.js',
  './js/save.js',
  './js/devices/dm1997/data.js',
  './js/devices/dm1997/profiles.js',
  './js/devices/dm1997/engine.js',
  './js/devices/dm1997/battle.js',
  './js/devices/dm20/data.js',
  './js/devices/dm20/profiles.js',
  './js/devices/dm20/engine.js',
  './js/devices/dm20/battle.js',
  './js/devices/dm20/slots.js',
  './js/devices/dm20/colosseum.js',
  './js/devices/dm20/status-jp.js',
  './icons/bezel/status.png',
  './icons/bezel/feed.png',
  './icons/bezel/train.png',
  './icons/bezel/battle.png',
  './icons/bezel/arrows.png',
  './icons/bezel/flush.png',
  './icons/bezel/light.png',
  './icons/bezel/medic.png',
  './icons/bezel/call.png',
  './icons/shell/dm20-icons/status.png',
  './icons/shell/dm20-icons/feed.png',
  './icons/shell/dm20-icons/train.png',
  './icons/shell/dm20-icons/colosseum.png',
  './icons/shell/dm20-icons/flush.png',
  './icons/shell/dm20-icons/light.png',
  './icons/shell/dm20-icons/medic.png',
  './icons/shell/dm20-icons/album.png',
  './icons/shell/dm20-icons/connect.png',
  './icons/shell/dm20-icons/call.png',
  './icons/shell/dm1997-icons/status.png',
  './icons/shell/dm1997-icons/feed.png',
  './icons/shell/dm1997-icons/train.png',
  './icons/shell/dm1997-icons/battle.png',
  './icons/shell/dm1997-icons/flush.png',
  './icons/shell/dm1997-icons/light.png',
  './icons/shell/dm1997-icons/medic.png',
  './icons/shell/dm1997-icons/call.png',
  './js/battle.js',
  './js/link-config.js',
  './js/link-stats.js',
  './js/link-room.js',
  './js/steps.js',
  './js/audio.js',
  './js/buttons.js',
  './js/devices/registry.js',
  './js/clock-hold.js',
  './js/lights-off.js',
  './js/devices/pendulum/data.js',
  './js/devices/pendulum/versions.js',
  './js/devices/pendulum/sprites.js',
  './js/devices/pendulum/sprites-extra.js',
  './js/devices/pendulum/shake.js',
  './js/devices/pendulum/engine.js',
  './js/devices/pendulum/ui.js',
  './js/devices/pen20/data.js',
  './js/devices/pen20/sprites.js',
  './js/devices/pen20/engine.js',
  './js/devices/pen20/profiles.js',
  './js/devices/pen20/ui.js',
  './js/devices/digivice/data.js',
  './js/devices/digivice/sprites.js',
  './js/devices/digivice/engine.js',
  './js/devices/digivice/profiles.js',
  './js/devices/digivice/ui.js',
  './js/devices/dmc-godzilla/data.js',
  './js/devices/dmc-godzilla/sprites.js',
  './js/devices/dmc-godzilla/engine.js',
  './js/devices/dmc-godzilla/profiles.js',
  './js/devices/dmc-godzilla/ui.js',
  './js/devices/dm20/ui.js',
  './js/engine.js',
  './js/ui.js',
  './vendor/lz-string.min.js',
  './vendor/qrcode.min.js',
  './vendor/jsQR.min.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-192-maskable.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.png',
  './icons/splash-1280x800.png',
  './icons/splash-1290x2796.png',
  './icons/shell/digivice-jou.webp',
  './icons/shell/digivice-koushiro.webp',
  './icons/shell/digivice-mimi.webp',
  './icons/shell/digivice-sora.webp',
  './icons/shell/digivice-takeru.webp',
  './icons/shell/digivice-v1.webp',
  './icons/shell/digivice-v2.webp',
  './icons/shell/digivice-yamato.webp',
  './icons/shell/dm1997-v1.webp',
  './icons/shell/dm1997-v2.webp',
  './icons/shell/dm1997-v3.webp',
  './icons/shell/dm1997-v4.webp',
  './icons/shell/dm1997-v5.webp',
  './icons/shell/dm20-alpha.webp',
  './icons/shell/dm20-brown.webp',
  './icons/shell/dm20-omega.webp',
  './icons/shell/dm20-zuba.webp',
  './icons/shell/dmc-gz-black.webp',
  './icons/shell/dmc-gz-classic.webp',
  './icons/shell/pen-1-0.webp',
  './icons/shell/pen-1-5.webp',
  './icons/shell/pen-2-0.webp',
  './icons/shell/pen-2-5.webp',
  './icons/shell/pen-20th-sb.webp',
  './icons/shell/pen-20th-sk.webp',
  './icons/shell/pen-3-0.webp',
  './icons/shell/pen-3-5.webp',
  './icons/shell/pen-4-0.webp',
  './icons/shell/pen-4-5.webp',
  './icons/shell/pen-5-0.webp',
  './icons/shell/pen-5-5.webp',
  './icons/shell/pen-zero.webp'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(ASSETS.map(function (url) {
        var bust = url + (url.indexOf('?') < 0 ? '?v=' + CACHE : '&v=' + CACHE);
        var req = new Request(bust, { cache: 'reload' });
        return fetch(req).then(function (res) {
          if (!res || !res.ok) throw new Error('precache ' + url + ' ' + (res && res.status));
          return Promise.resolve(cleanResponse(res)).then(function (clean) { return cache.put(url, clean); });
        });
      })).then(function () { return precacheSpritePack(cache); });
    })
    // v186: no skipWaiting here. Taking over a running page mid-session let
    // an old page (old JS, old shells in memory) pull new files from the new
    // cache, and old caches were deleted under it. The page sends
    // SKIP_WAITING only while it is hidden / still booting, then reloads.
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// v186: answer only from THIS version's cache (the global cache lookup searched every
// cache, so a file could come from an older build's cache).
function matchOwn(req) {
  return caches.open(CACHE).then(function (cache) { return cache.match(req, { ignoreSearch: true }); });
}

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k !== CACHE && k.indexOf('digivice-') === 0;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// iOS Safari refuses to serve a redirected response to a navigation
// ("Response served by service worker has redirections"). Re-wrap it.
function cleanResponse(res) {
  if (!res.redirected) return res;
  return res.blob().then(function (body) {
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  });
}

// Runtime entries are stored without the query (?v=186, ?source=pwa) so a
// later lookup with ignoreSearch finds exactly one copy per file.
function stripV(req) {
  var u = new URL(req.url);
  return u.origin + u.pathname;
}

function cacheable(res) {
  return res && res.status === 200 && res.type === 'basic' && !res.redirected;
}

// v126: user sprites ship as dm1997.pack + revision.json (one pack fetch, not 1000+ PNGs).
var USER_SPRITES_DIR = './assets/user-sprites/';
function precacheSpritePack(cache) {
  var urls = [
    USER_SPRITES_DIR + 'revision.json',
    USER_SPRITES_DIR + 'manifest.json'
  ];
  // v185: Eric's COLOR backgrounds (manifest "backgrounds"), day only for now.
  for (var v = 1; v <= 5; v++) urls.push(USER_SPRITES_DIR + 'backgrounds/dm1997_v' + v + '_day.png');
  // v227: DM20 egg backgrounds (Zuba..Doru = v1-5 dusk, Anime Agumon..Meicoo = v1-5 night).
  for (var v2 = 1; v2 <= 5; v2++) { urls.push(USER_SPRITES_DIR + 'backgrounds/dm1997_v' + v2 + '_dusk.png'); urls.push(USER_SPRITES_DIR + 'backgrounds/dm1997_v' + v2 + '_night.png'); }
  // v334 + v371: Digital Monster COLOR Godzilla 70th Edition 4-tier G-Cell BG 1 & 2 + static/unlock BGs.
  for (var gt = 1; gt <= 4; gt++) {
    urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_lv' + gt + '_day.png');
    urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_lv' + gt + '_dusk.png');
    urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_lv' + gt + '_night.png');
    urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg2_lv' + gt + '_day.png');
    urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg2_lv' + gt + '_dusk.png');
    urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg2_lv' + gt + '_night.png');
  }
  urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_ocean_floor.png');
  urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_logo.png');
  urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_70th.png');
  urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_wargreymon_gerosion.png');
  urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_shobijin.png');
  for (var gv = 1; gv <= 5; gv++) urls.push(USER_SPRITES_DIR + 'backgrounds/dmgz_bg_ver' + gv + '.png');
  return fetch(new Request(USER_SPRITES_DIR + 'revision.json', { cache: 'reload' })).then(function (res) {
    return res.ok ? res.json() : {};
  }).then(function (rev) {
    if (rev && rev.pack) urls.push(USER_SPRITES_DIR + rev.pack);
    return Promise.all(urls.map(function (url) {
      return fetch(new Request(url, { cache: 'reload' })).then(function (res) {
        if (cacheable(res)) return cache.put(url, res);
      }).catch(function () {});
    }));
  }).catch(function () {});
}
function isUserSprite(url) {
  return url.pathname.indexOf('/assets/user-sprites/') !== -1;
}

function appShell() {
  return matchOwn(APP_SHELL).then(function (r) {
    return r || matchOwn('./');
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var isNav = req.mode === 'navigate' || (req.destination === 'document');
  if (isNav) {
    // Cached app shell first (works offline with any query string). The
    // HTML only changes with a new sw.js version, which re-precaches it
    // together with matching JS, so HTML and JS never mix versions.
    event.respondWith(
      appShell().then(function (cached) {
        if (cached) return cached;
        return fetch(req).catch(function () {
          return new Response('<h1>Offline</h1>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        });
      })
    );
    return;
  }
  if (isUserSprite(url)) {
    // Cache-first: use local pack/revision; bump revision.json + sw cache to ship new art.
    event.respondWith(
      matchOwn(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (res) {
          if (cacheable(res)) {
            var copy = res.clone();
            caches.open(CACHE).then(function (cache) { cache.put(stripV(req), copy); });
          }
          return res;
        });
      }).catch(function () {
        return new Response('', { status: 504, statusText: 'offline' });
      })
    );
    return;
  }
  event.respondWith(
    matchOwn(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (cacheable(res)) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(stripV(req), copy); });
        }
        return res;
      }).catch(function () {
        return new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});
