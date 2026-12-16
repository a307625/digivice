/**
 * Official 8×8 attack dots (技ドット) fired in a battle.
 * Source: NHOKO 16×16 summary, the published GIF reduced 2:1.
 * https://nhoko.xxxxxxxx.jp/16-w2.html
 * https://nhoko.xxxxxxxx.jp/20th-w-list.html (DM20 strong/weak attack dots,
 * cross-checked with Digital Monster Ver.20th Artbook / Spriters Resource #148724).
 * brick: Digital Monster (1997) section, the normal shot.
 * dm20 / dm20Weak: Digital Monster Ver.20th strong & weak attack dots.
 * pen: Pendulum section.
 * other: Revive / Re:Digitize, only when that species has no brick or pendulum cell.
 * A species with no published cell is absent. The battle keeps the shared shot.
 * Where the Digital Monster Color firmware has that same cell in color,
 * the battle uses those official colors. A different color drawing is not substituted.
 */
(function (root) {
  'use strict';
  var INK = '#1a1c16ff';
  var DOTS = {
    'awa': ['00111100','01000010','10110001','10100001','10000001','10100001','01000010','00111100'],
    'awa2': ['00000000','00111000','01000100','10100010','10001010','10011010','01000100','00111000'],
    'awa3': ['00111100','01000010','10010001','10000101','10000101','10011001','01000010','00111100'],
    'awa4': ['01100000','10010000','10010100','01100000','00011000','00100100','00100101','00011000'],
    'awa5': ['00110000','01001000','10000100','10000101','01001000','00110010','00000101','00000010'],
    'ax': ['00001110','01101011','01011101','00111111','11111100','10111010','11010101','01110011'],
    'b-pearl': ['00111100','01100110','11011011','10101101','10111101','11011011','01100110','00111100'],
    'banana': ['01100000','10100000','10011001','01000111','10111011','10000010','01000110','00111100'],
    'bat': ['11110000','11010000','10000010','11000111','00001011','00010111','00111111','00011111'],
    'blade': ['00011111','00100001','01011111','10111111','01011111','00100001','00011111','00000000'],
    'blast': ['00111101','01010000','10100110','10101011','10101111','10100110','01010000','00111101'],
    'blast2': ['00111101','01010000','00100110','00101011','00101111','00100110','01010000','00111101'],
    'bom': ['00001100','00010010','01111001','10011101','11111100','11111100','11111100','01111000'],
    'branch': ['11111000','00011000','11111100','00011100','01111111','00001111','00001111','00111100'],
    'bubble': ['00000000','01100010','10010101','10010010','01100000','00000100','00001010','00000100'],
    'bullet': ['00000000','00011111','01100011','10111111','11111111','01111111','00011111','00000000'],
    'bullet2': ['00000000','00111011','01100100','10111110','11111110','01111100','00111011','00000000'],
    'cherry': ['00000001','01101111','10110001','11110001','01100110','00001011','00001111','00000110'],
    'dart': ['00000000','00000100','01111101','11110011','01111101','00000100','00000000','00000000'],
    'dokuro': ['00111110','01111111','01001001','01111111','01110111','00111110','00101010','00000000'],
    'fang': ['11111100','10000110','10111110','11000011','01011111','01100101','01001001','00011111'],
    'fire': ['00000000','01100000','11111000','11111110','11111111','11111110','11111000','01100000'],
    'fire-hm': ['00000011','10011001','11001101','00000110','10000110','11001101','10011001','00000011'],
    'fire2': ['00001111','00111010','01000010','10011010','10111010','10111010','01010100','00111000'],
    'fire4': ['00001001','00011011','01101101','11000001','10000011','10000010','11000010','01111100'],
    'fish': ['01111101','10100011','01000101','00111000','01111101','10100011','01000101','00111000'],
    'flame': ['00111101','01110000','11011101','10111110','10111110','11011101','01110000','00111101'],
    'flame2': ['00000000','00111110','01111100','11001110','10000111','11001110','01111100','00111110'],
    'flower': ['00000000','01101100','10011010','11010010','01101100','10010110','10110010','01101100'],
    'flower2': ['00000000','01101100','10010010','10111010','01101100','10111010','10010010','01101100'],
    'gaia': ['00111100','01011010','10100101','11010011','11000011','10100101','01011010','00111100'],
    'gear': ['00101000','01111100','11111110','01101100','11111110','01111100','00101000','00000000'],
    'gear2': ['00111100','01111010','11001101','11001011','11111001','10100101','01010010','00111100'],
    'hammer': ['11011000','10100100','01000100','10001000','10010100','01101010','00000101','00000011'],
    'hari': ['00000000','00000111','00111001','11000010','00111001','00000111','00000000','00000000'],
    'hari2': ['00000000','00000011','00111101','11000001','00111101','00000011','00000000','00000000'],
    'hasami': ['01111110','00100111','00010011','00001001','00010011','00100111','01111110','00000000'],
    'hasami2': ['01111110','00100111','00010011','00001001','00001101','00010011','00100111','01111110'],
    'heart': ['01101100','10111110','10111110','11111110','01111100','00111000','00010000','00000000'],
    'heart2': ['00000000','01101100','11110110','11101110','11110110','01101100','00101000','00010000'],
    'heart3': ['01101100','11111110','10111110','10111110','11111110','01111100','00111000','00010000'],
    'hone': ['01100000','10100000','11010000','00101000','00010100','00001011','00000101','00000110'],
    'horn': ['00000000','00000011','11111101','01000001','00110001','00001111','00000000','00000000'],
    'horn-b': ['01110000','10100000','10100000','10110000','10111000','01011111','00101111','00011111'],
    'horn-g': ['00000000','00111110','01000001','10000001','11111001','10000101','00000011','00000000'],
    'horn-i': ['00000000','11000000','10110000','01001111','00100001','00011001','00000111','00000000'],
    'kama': ['00111111','01111111','11000011','10111111','11000001','10000001','00000001','00000001'],
    'kiwi': ['00111000','11010100','00100010','00100001','00100001','00100001','00010010','00101101'],
    'light': ['00100001','00001000','10011100','00110110','00011100','01001001','10100000','01000100'],
    'mame': ['00011111','11000010','10100000','00011001','00011001','10100000','11000010','00011111'],
    'mash': ['11000011','10100101','10111110','11011000','10101000','01110110','01101001','00011111'],
    'missile': ['00000000','00111101','01010011','10110001','11110001','01110011','00111101','00000000'],
    'missile2': ['00000000','00111111','01011101','10111101','11111101','01111101','00111111','00000000'],
    'missile3': ['00111111','01100111','11001111','11111111','11110111','01000011','00111111','00000000'],
    'nale': ['00011111','01111111','11111111','11100001','11000001','10111111','11000000','10000000'],
    'nami': ['00110100','01101000','11010000','01101000','00110100','01101000','11010000','01101000'],
    'neko': ['00000000','00000110','00110110','00110000','00000110','01101111','01101111','00000110'],
    'nuts': ['00000011','00111000','01000100','10000010','10000010','01000100','00111000','00000011'],
    'onpa': ['01000000','10100100','10101010','10101010','10101010','10101010','10100100','01000000'],
    'onpu': ['00001000','00001110','00001111','00001001','01111001','10111010','11111000','01110000'],
    'onpu2': ['00001111','00111111','00111001','00100001','00100001','00100111','11100111','11100000'],
    'prog': ['00000000','00111111','01000010','10111100','10101111','10111100','01000010','00111111'],
    'pump': ['00000000','00011000','01101110','10010101','10110111','10111111','01111110','00000000'],
    'punch': ['00000000','01111000','11111100','11111111','11000101','10111101','01111111','00000000'],
    'scissor-g': ['11111100','01011110','00101111','00010111','00001011','00010101','00101111','01111110'],
    'seed': ['00110110','01001001','01110111','00001000','01101000','10111000','11110000','01100000'],
    'shock': ['00111111','01100110','11001100','10011110','11001100','01100110','00111111','00000000'],
    'shot': ['01111111','00101111','00100101','00100100','00100100','00100101','00101111','01111111'],
    'shuriken': ['00000110','11110110','11001010','00100010','01000100','01010011','01101111','01100000'],
    'slash': ['00001110','00010100','00101000','01001000','01011000','01011000','01011100','00111110'],
    'slash-o': ['11000111','10101111','01001111','01000111','01000111','01000111','01000011','00000001'],
    'slash3': ['00011110','00101100','01011000','01011000','01011000','01011000','00101100','00011110'],
    'smoke': ['00111000','01000110','01000001','10000001','10000001','10000010','01100100','00011110'],
    'smoke2': ['00111000','01000100','10010010','10100010','10100010','10011100','01000010','00111111'],
    'star': ['00000101','00101110','01110101','11011000','01110101','00101110','00000101','00000000'],
    'sumi': ['01110000','11111000','11111000','11111000','01111000','00011100','00000010','00000000'],
    'sumi2': ['00111110','01111111','11111111','11101111','11100110','01110000','00111101','00000000'],
    'sumi3': ['00111100','01111110','11111111','11111111','11111111','11111110','01111000','00111101'],
    'sword': ['00000000','00000010','11111110','10000011','01111110','00000010','00000000','00000000'],
    'sword-t': ['00000000','00000100','11111111','01000111','00111100','00000100','00000000','00000000'],
    'tama': ['00111100','01111010','11111101','11111101','11111111','11111111','01111110','00111100'],
    'tama2': ['00000000','00111000','01011100','11111110','10111110','10111110','01011100','00111000'],
    'thunder': ['00000001','00010011','00110111','01111110','11111100','11011000','10010000','00000000'],
    'thunder-j': ['11111000','11110001','11100011','11000001','11100011','11000111','10001111','00011111'],
    'thunder2': ['00011110','00011110','01111000','01111000','01100000','11100000','10000000','00000000'],
    'thunder3': ['00000111','00001110','00011100','00111111','00001110','00011100','00111000','01110000'],
    'time': ['00111000','00110000','00101000','00000100','00000010','00000100','00011000','00011000'],
    'toge': ['00011110','01111000','00000000','11111000','00011110','00000000','01111000','00011110'],
    'toge2': ['00000000','00111100','11000100','00111100','00000000','00001111','00110001','00001111'],
    'un': ['00000000','01000000','00100010','01001001','00011010','00101100','01011110','01111110'],
    'v': ['00011110','00101100','01011000','10110000','10110000','01011000','00101100','00011110'],
    'v2': ['00110011','10011001','11001100','11100110','11100110','11001100','10011001','00110011'],
    'virus': ['01001010','11011011','00100100','11011010','01011011','00100100','11011011','01010010'],
    'wind': ['00110011','01100110','11001100','10011000','10011000','11001100','01100110','00110011'],
    'wing': ['00001111','00010001','00101010','01010010','01100100','01001000','11110000','00000000'],
    'wing2': ['11100000','00100011','10001111','00010111','00101111','00111111','01111111','01111111'],
    'yari': ['00000000','00000000','11100000','00110000','11111111','00110000','11100000','00000000'],
  };
  var BY = {
    aegisdramon: { dm20: 'missile', dm20Weak: 'nami' },
    aerovdramon: { pen: 'v2' },
    agumon: { brick: 'fire', dm20: 'fire', dm20Weak: 'fang', pen: 'fire', other: 'flame2' },
    airdramon: { brick: 'hari', dm20: 'hari', dm20Weak: 'virus', other: 'slash3' },
    alphamon: { dm20: 'hari', dm20Weak: 'tama' },
    andromon: { brick: 'missile', dm20: 'slash3', dm20Weak: 'missile', pen: 'slash3', other: 'blast' },
    angemon: { brick: 'punch', dm20: 'punch', dm20Weak: 'star', pen: 'punch', other: 'gaia' },
    angewomon: { pen: 'thunder2', other: 'gaia' },
    anomalocarimon: { pen: 'hasami2' },
    apollomon: { dm20: 'fire4', dm20Weak: 'flame' },
    asuramon: { pen: 'punch' },
    atlurkabuterimon: { pen: 'horn-b', other: 'onpa' },
    babumon: { pen: 'awa2' },
    babydmon: { dm20: 'sumi2' },
    bakemon: { brick: 'punch', dm20: 'punch', dm20Weak: 'dokuro', pen: 'dokuro', other: 'branch' },
    bakumon: { pen: 'smoke2' },
    banchomamemon: { dm20: 'prog', dm20Weak: 'shock' },
    baohackmon: { dm20: 'fang', dm20Weak: 'slash3' },
    barbamon: { dm20: 'bom', dm20Weak: 'dokuro' },
    beelzebumon: { dm20: 'missile2', dm20Weak: 'toge' },
    belialvamdemon: { dm20: 'flame', dm20Weak: 'toge' },
    belphemon_rm: { dm20: 'flame', dm20Weak: 'fire2' },
    betamon: { brick: 'thunder', dm20: 'thunder', dm20Weak: 'slash' },
    bigmamemon: { pen: 'mame' },
    birdramon: { brick: 'hari', dm20: 'hari', dm20Weak: 'fire2', pen: 'wing', other: 'flame2' },
    blitzgreymon: { dm20: 'toge', dm20Weak: 'thunder' },
    blossomon: { pen: 'flower2' },
    boltmon: { pen: 'ax' },
    botamon: { brick: 'awa' },
    breakdramon: { dm20: 'nale', dm20Weak: 'hari' },
    candmon: { pen: 'fire2', other: 'fire2' },
    centalmon: { brick: 'flame', dm20: 'flame', dm20Weak: 'fire' },
    choromon: { pen: 'light' },
    clockmon: { pen: 'time' },
    cockatrimon: { brick: 'flame', dm20: 'flame', dm20Weak: 'slash3' },
    coelamon: { brick: 'hari', dm20: 'hari', dm20Weak: 'toge', pen: 'hari' },
    coredramon_blue: { dm20: 'flame2', dm20Weak: 'shot' },
    coredramon_green: { dm20: 'flame2', dm20Weak: 'shot' },
    coronamon: { dm20: 'punch', dm20Weak: 'fire2' },
    craniummon: { dm20: 'slash3', dm20Weak: 'hari' },
    crescemon: { dm20: 'slash3', dm20Weak: 'hari' },
    cresgarurumon: { dm20: 'slash3', dm20Weak: 'blade' },
    cyberdramon: { pen: 'missile3' },
    cyclomon: { brick: 'flame', dm20: 'flame', dm20Weak: 'hari' },
    dagomon: { pen: 'yari' },
    darktyranomon: { brick: 'flame', dm20: 'flame', dm20Weak: 'fang' },
    deathmeramon: { pen: 'fire-hm' },
    deathmon: { dm20: 'onpa', dm20Weak: 'blade' },
    deltamon: { brick: 'hari', dm20: 'hone', dm20Weak: 'hari' },
    demon: { dm20: 'flame', dm20Weak: 'branch', pen: 'flame2' },
    deramon: { pen: 'nuts' },
    devidramon: { brick: 'punch', dm20: 'punch', dm20Weak: 'hari' },
    devimon: { brick: 'punch', dm20: 'punch', dm20Weak: 'slash3', pen: 'fang', other: 'yari' },
    dianamon: { dm20: 'kama', dm20Weak: 'hari' },
    digitamamon: { brick: 'heart', dm20: 'tama', dm20Weak: 'heart3' },
    dodomon: { dm20: 'tama', dm20Weak: 'hari' },
    dokugumon: { pen: 'hari2' },
    dorimon: { dm20: 'tama', dm20Weak: 'wind' },
    dorugamon: { dm20: 'b-pearl', dm20Weak: 'tama' },
    doruguremon: { dm20: 'slash', dm20Weak: 'tama' },
    dorumon: { dm20: 'bullet2', dm20Weak: 'tama' },
    dracomon: { dm20: 'sumi2', dm20Weak: 'slash' },
    drimogemon: { brick: 'hari', dm20: 'hone', dm20Weak: 'hari' },
    duftmon: { dm20: 'b-pearl', dm20Weak: 'slash3' },
    dukemon: { dm20: 'onpa', dm20Weak: 'hari' },
    duramon: { dm20: 'slash3', dm20Weak: 'onpa' },
    durandamon: { dm20: 'blade', dm20Weak: 'slash' },
    dynasmon: { dm20: 'b-pearl', dm20Weak: 'flame' },
    ebidramon: { pen: 'hasami2' },
    elecmon: { brick: 'thunder', dm20: 'thunder', dm20Weak: 'toge' },
    etemon: { brick: 'heart', dm20: 'tama', dm20Weak: 'heart3', other: 'banana' },
    examon: { dm20: 'prog', dm20Weak: 'slash3', other: 'blast' },
    extyranomon: { brick: 'heart', dm20: 'tama', dm20Weak: 'heart3' },
    firamon: { dm20: 'fang', dm20Weak: 'bom' },
    flaremon: { dm20: 'punch', dm20Weak: 'onpa' },
    floramon: { pen: 'bubble' },
    flymon: { brick: 'hari', dm20: 'hari', dm20Weak: 'onpa' },
    gabumon: { brick: 'fire', dm20: 'fire', dm20Weak: 'horn', pen: 'fire', other: 'horn-g' },
    ganimon: { pen: 'scissor-g' },
    gankoomon: { dm20: 'punch', dm20Weak: 'slash3' },
    garbamon: { pen: 'un' },
    garudamon: { pen: 'wing2', other: 'flame2' },
    garurumon: { brick: 'flame', dm20: 'flame', dm20Weak: 'hari', pen: 'flame', other: 'horn' },
    garurumon_anime: { dm20: 'flame', dm20Weak: 'fang' },
    gazimon: { brick: 'fire', dm20: 'fire', dm20Weak: 'toge' },
    gekomon: { pen: 'onpu' },
    gesomon: { pen: 'sumi' },
    giromon: { brick: 'bom', dm20: 'bom', dm20Weak: 'blade' },
    gizamon: { brick: 'thunder', dm20: 'thunder', dm20Weak: 'slash' },
    gomamon: { pen: 'fish', other: 'hari2' },
    gracenovamon: { dm20: 'fire4', dm20Weak: 'toge' },
    greymon: { brick: 'flame', dm20: 'flame', dm20Weak: 'horn', pen: 'flame', other: 'flame2' },
    greymon_anime: { dm20: 'flame', dm20Weak: 'hari' },
    groundramon: { dm20: 'punch', dm20Weak: 'tama' },
    gryphomon: { pen: 'shot' },
    guardromon: { pen: 'bullet2', other: 'blast' },
    hackmon: { dm20: 'fang', dm20Weak: 'fire' },
    hagurumon: { pen: 'gear', other: 'gear2' },
    hangyomon: { pen: 'yari' },
    hanumon: { pen: 'toge' },
    heracleskabuterimon: { pen: 'blast', other: 'onpa' },
    hiandromon: { dm20: 'blast', dm20Weak: 'awa' },
    holyangemon: { pen: 'b-pearl', other: 'gaia' },
    holydramon: { pen: 'flame2' },
    hououmon: { pen: 'light', other: 'flame2' },
    igamon: { pen: 'shuriken' },
    ikkakumon: { pen: 'horn-i', other: 'hari2' },
    imperialdramon_pm: { dm20: 'slash3', dm20Weak: 'slash' },
    jesmon: { dm20: 'slash3', dm20Weak: 'virus' },
    jureimon: { pen: 'cherry' },
    kabuterimon: { brick: 'flame', dm20: 'flame', dm20Weak: 'horn', pen: 'flame', other: 'onpa' },
    kapurimon: { pen: 'onpa' },
    kingetemon: { dm20: 'onpu2', dm20Weak: 'b-pearl', other: 'un' },
    kiwimon: { pen: 'kiwi' },
    knightmon: { pen: 'sword' },
    kokuwamon: { pen: 'hasami2' },
    koromon: { brick: 'awa' },
    kunemon: { brick: 'thunder', dm20: 'thunder', dm20Weak: 'toge' },
    kuwagamon: { brick: 'punch', dm20: 'punch', dm20Weak: 'hasami', pen: 'punch' },
    ladydevimon: { pen: 'bat', other: 'dokuro' },
    lasttyranomon: { dm20: 'flame', dm20Weak: 'shock' },
    lekismon: { dm20: 'awa', dm20Weak: 'hari' },
    leomon: { brick: 'punch', dm20: 'punch', dm20Weak: 'hone', pen: 'punch', other: 'slash' },
    leviamon: { dm20: 'fang', dm20Weak: 'slash3' },
    lilithmon: { dm20: 'heart3', dm20Weak: 'branch' },
    lillymon: { pen: 'blast2' },
    lordknightmon: { dm20: 'punch', dm20Weak: 'slash' },
    lucemon_fm: { dm20: 'tama', dm20Weak: 'punch' },
    lunamon: { dm20: 'awa', dm20Weak: 'fang' },
    magnamon: { dm20: 'thunder', dm20Weak: 'flame2' },
    mamemon: { brick: 'bom', dm20: 'bom', dm20Weak: 'punch' },
    mammon: { pen: 'horn-i' },
    marineangemon: { pen: 'heart', other: 'toge2' },
    marinedevimon: { pen: 'sumi3' },
    mechanorimon: { pen: 'shot' },
    megadramon: { brick: 'missile', dm20: 'slash3', dm20Weak: 'missile', pen: 'missile3', other: 'hasami2' },
    megaseadramon: { pen: 'thunder-j', other: 'slash3' },
    meicoomon: { dm20: 'tama', dm20Weak: 'fang' },
    meicrackmon: { dm20: 'flame', dm20Weak: 'fang' },
    meramon: { brick: 'punch', dm20: 'punch', dm20Weak: 'fire2', pen: 'punch', other: 'fire2' },
    metalgarurumon: { dm20: 'fire4', dm20Weak: 'horn', pen: 'flame2', other: 'horn' },
    metalgreymon: { brick: 'missile', dm20: 'missile', dm20Weak: 'fang', pen: 'missile', other: 'flame2' },
    metalgreymon_va: { brick: 'missile', dm20: 'missile', dm20Weak: 'fang', pen: 'missile', other: 'flame2' },
    metalmamemon: { brick: 'bom', dm20: 'bom', dm20Weak: 'fang', pen: 'tama2' },
    metalseadramon: { pen: 'blast' },
    metaltyranomon: { brick: 'missile', dm20: 'slash3', dm20Weak: 'missile' },
    mojyamon: { brick: 'hari', dm20: 'hone', dm20Weak: 'hari' },
    mokumon: { pen: 'smoke' },
    monochromon: { brick: 'flame', dm20: 'flame', dm20Weak: 'slash', pen: 'flame' },
    monzaemon: { brick: 'heart', dm20: 'heart3', dm20Weak: 'punch', other: 'neko' },
    motimon: { pen: 'awa3' },
    mugendramon: { dm20: 'prog', dm20Weak: 'horn', pen: 'blast' },
    murmukusmon: { dm20: 'flame', dm20Weak: 'punch' },
    mushmon: { pen: 'mash' },
    nanimon: { brick: 'un' },
    nanomon: { brick: 'bom', dm20: 'bom', dm20Weak: 'star' },
    numemon: { brick: 'un', other: 'awa5' },
    nyaromon: { dm20: 'smoke2', pen: 'toge' },
    nyokimon: { pen: 'seed' },
    octomon: { pen: 'sumi2' },
    ogremon: { brick: 'punch', dm20: 'punch', dm20Weak: 'hone' },
    omegamon: { dm20: 'slash3', dm20Weak: 'flame2', pen: 'slash-o', other: 'flame' },
    omegamon_alter_s: { dm20: 'flame2', dm20Weak: 'slash3' },
    omegamon_alters: { dm20: 'flame2', dm20Weak: 'slash3' },
    pagumon: { brick: 'awa' },
    palmon: { brick: 'thunder', dm20: 'thunder', dm20Weak: 'flower2', pen: 'thunder' },
    patamon: { brick: 'fire', dm20: 'fire', dm20Weak: 'slash3', other: 'onpa' },
    petitmeramon: { pen: 'fire4' },
    petitmon: { dm20: 'fire2' },
    phantomon: { pen: 'kama' },
    piccolomon: { brick: 'bom', dm20: 'bom', dm20Weak: 'star', pen: 'bom' },
    pichimon: { dm20: 'awa', pen: 'awa4' },
    picodevimon: { pen: 'dart', other: 'bat' },
    piemon: { pen: 'sword-t' },
    pinocchimon: { dm20: 'flower2', dm20Weak: 'onpu2', pen: 'hammer' },
    pinochimon: { dm20: 'flower2', dm20Weak: 'onpu2', pen: 'hammer' },
    piyomon: { brick: 'fire', dm20: 'fire', dm20Weak: 'hari', pen: 'fire', other: 'onpa' },
    plesiomon: { pen: 'shot' },
    plotmon: { dm20: 'onpa', dm20Weak: 'neko', pen: 'onpa' },
    poyomon: { brick: 'awa' },
    pukamon: { dm20: 'awa', pen: 'awa3' },
    pukumon: { pen: 'toge' },
    pumpmon: { pen: 'pump' },
    punimon: { brick: 'awa' },
    pyocomon: { pen: 'flower' },
    raremon: { brick: 'un' },
    rasielmon: { dm20: 'tama', dm20Weak: 'star' },
    redveggiemon: { pen: 'smoke2' },
    revolmon: { pen: 'bullet' },
    rosemon: { pen: 'thunder-j', other: 'flower' },
    rukamon: { pen: 'onpa' },
    rusttyranomon: { dm20: 'flame', dm20Weak: 'shock' },
    sakumon: { dm20: 'horn' },
    sakuttomon: { dm20: 'horn' },
    saviorhackmon: { dm20: 'hari', dm20Weak: 'flame2' },
    saviorhuckmon: { dm20: 'hari', dm20Weak: 'flame2' },
    seadramon: { brick: 'hari', dm20: 'hari', dm20Weak: 'onpa', pen: 'hari', other: 'hari2' },
    shakomon: { pen: 'b-pearl' },
    shellmon: { brick: 'hari', dm20: 'hari', dm20Weak: 'nami' },
    skullgreymon: { brick: 'missile', dm20: 'missile2', dm20Weak: 'missile' },
    skullmammon: { dm20: 'gaia', dm20Weak: 'hone', pen: 'hone' },
    slayerdramon: { dm20: 'nale', dm20Weak: 'slash' },
    sleipmon: { dm20: 'blade', dm20Weak: 'nami' },
    sukamon: { brick: 'un', other: 'un' },
    tailmon: { pen: 'neko', other: 'fang' },
    tanemon: { brick: 'awa' },
    tankmon: { pen: 'missile2' },
    tentomon: { pen: 'thunder3', other: 'onpa' },
    thunderballmon: { pen: 'thunder2' },
    titamon: { dm20: 'slash3', dm20Weak: 'blade' },
    togemon: { pen: 'toge2' },
    tokomon: { brick: 'awa' },
    toyagumon: { pen: 'fire' },
    tsunomon: { brick: 'awa' },
    tuskmon: { brick: 'punch', dm20: 'punch', dm20Weak: 'horn' },
    tyranomon: { brick: 'flame', dm20: 'flame', dm20Weak: 'fang' },
    ulforcevdramon: { dm20: 'slash3', dm20Weak: 'slash' },
    unimon: { brick: 'flame', dm20: 'flame', dm20Weak: 'horn' },
    vademon: { brick: 'heart', dm20: 'onpa', dm20Weak: 'heart3' },
    vamdemon: { pen: 'bat', other: 'bat' },
    vdramon: { pen: 'v' },
    vegimon: { brick: 'un' },
    venomvamdemon: { pen: 'virus' },
    wargreymon: { dm20: 'b-pearl', dm20Weak: 'fang', pen: 'gaia', other: 'flame2' },
    warumonzaemon: { pen: 'heart2' },
    weregarurumon: { dm20: 'fang', dm20Weak: 'shock', pen: 'fang', other: 'horn' },
    whamon: { brick: 'hari', dm20: 'nami', dm20Weak: 'hari', pen: 'nami' },
    wingdramon: { dm20: 'wind', dm20Weak: 'slash' },
    wizarmon: { pen: 'thunder2' },
    woodmon: { pen: 'branch' },
    yukidarumon: { brick: 'punch', dm20: 'punch', dm20Weak: 'bubble' },
    yukimibotamon: { dm20: 'fire4', pen: 'virus' },
    yuramon: { brick: 'awa' },
    zubaeagermon: { dm20: 'slash3', dm20Weak: 'slash' },
    zubamon: { dm20: 'slash', dm20Weak: 'horn' },
    zudomon: { pen: 'flame2', other: 'hammer' },
    zurumon: { brick: 'awa' },
  };
  // Official color from the Digital Monster Color firmware
  // (tero0x original/dmc/v1, 24px = 8 dots x3).
  // hari uses color sprite 6, shifted up one row onto the mono needle's rows.
  var COLOR = {
    'bom': { pal: ['#00000000', '#6b5531ff', '#9c7d52ff', '#313131ff', '#212429ff', '#191c21ff', '#d64919ff', '#efefefff', '#bdbebdff', '#d60000ff', '#6b6d73ff', '#5a5d63ff'], rows: ['00001200', '00020010', '03345006', '37834509', '5ab34500', '54334500', '55445500', '05555000'] }, // dmc 8
    'branch': { pal: ['#00000000', '#c50029ff', '#735173ff', '#947194ff', '#523152ff'], rows: ['12223000', '00042000', '12223200', '00042200', '01223233', '00004222', '00002244', '00124400'] }, // dmc 54
    'bullet': { pal: ['#00000000', '#b58e10ff', '#6b5510ff', '#efd78cff', '#8c6d10ff'], rows: ['00000000', '00011112', '01133312', '13111112', '24411112', '02444442', '00022222', '00000000'] }, // dmc 104
    'bullet2': { pal: ['#00000000', '#3a3942ff', '#adaab5ff', '#efe7e6ff', '#8c8a94ff', '#4a454aff', '#63616bff'], rows: ['00000000', '00111011', '01233100', '13444210', '15666610', '01555100', '00111011', '00000000'] }, // dmc 40
    'cherry': { pal: ['#00000000', '#198e19ff', '#ef0031ff', '#c5183aff', '#105910ff', '#f7b2bdff', '#ad1031ff'], rows: ['00000001', '02301144', '25360004', '33360004', '06600230', '00002536', '00003336', '00000660'] }, // dmc 96
    'dart': { pal: ['#00000000', '#63bedeff', '#4aa6ceff', '#adaaa5ff', '#6b419cff', '#9459d6ff', '#c5e7f7ff', '#31829cff'], rows: ['00000000', '00000100', '01111201', '31456672', '07777707', '00000700', '00000000', '00000000'] }, // dmc 77
    'fang': { pal: ['#00000000', '#a5aaadff', '#7b797bff', '#636163ff', '#ffffffff', '#c5caceff', '#5a5952ff', '#4a413aff', '#423d3aff'], rows: ['11223300', '14455670', '25123370', '31445677', '01533387', '02300147', '03001453', '00022233'] }, // dmc 27
    'fire': { pal: ['#00000000', '#ff2000ff', '#f76129ff'], rows: ['00000000', '01100000', '11111000', '11222110', '12222221', '11222110', '11111000', '01100000'] }, // dmc 2
    'flame': { pal: ['#00000000', '#c50800ff', '#de4110ff', '#de8a19ff', '#deb619ff', '#de6910ff'], rows: ['00112301', '01220000', '12435201', '14352210', '14352210', '12435201', '01220000', '00112301'] }, // dmc 4
    'gaia': { pal: ['#00000000', '#73b2d6ff', '#bddfefff', '#94cee6ff', '#ffffffff', '#d6e7f7ff', '#5296b5ff'], rows: ['00111100', '01222310', '12445231', '12452236', '12522236', '13422336', '06333360', '00666600'] }, // dmc 1, the blue sphere WarGreymon fires
    'gear': { pal: ['#00000000', '#5a5d5aff', '#192021ff', '#293131ff', '#424542ff'], rows: ['00101000', '02232200', '12144220', '03404300', '12443220', '02232200', '00303000', '00000000'] }, // dmc 102
    'heart': { pal: ['#00000000', '#bf63b4ff', '#f866c0ff', '#e73099ff', '#ffbdffff'], rows: ['01101100', '12313310', '24233310', '12333310', '01333100', '00131000', '00010000', '00000000'] }, // dmc 111
    'hari': { pal: ['#00000000', '#424542ff', '#6b6963ff', '#e6e7d6ff', '#cecebdff', '#f7f3f7ff', '#bdbaadff'], rows: ['00000000', '00000112', '00112342', '12534620', '00112342', '00000112', '00000000', '00000000'] }, // dmc 6, up 1 row onto the mono needle
    'light': { pal: ['#00000000', '#ce9a08ff', '#e6c663ff', '#f7ebceff'], rows: ['00100001', '00001000', '10012100', '00123210', '00012100', '01001001', '13100000', '01000100'] }, // dmc 92
    'missile': { pal: ['#00000000', '#4a4952ff', '#63615aff', '#efebefff', '#adaab5ff', '#c5beb5ff', '#8c8a94ff', '#63616bff', '#b5aa9cff', '#94928cff', '#52515aff'], rows: ['00000000', '00112202', '01345522', '13665552', '17778892', '01aa9922', '00112202', '00000000'] }, // dmc 3
    'nami': { pal: ['#00000000', '#295dd6ff', '#4a79efff', '#ceeff7ff', '#a5ceefff'], rows: ['00122320', '01243200', '12432000', '01243200', '00124320', '01243200', '12432000', '01243200'] }, // dmc 10
    'neko': { pal: ['#00000000', '#efb2efff', '#e68ee6ff', '#de65d6ff', '#bd41b5ff'], rows: ['00000000', '00000120', '00120340', '00340000', '00000230', '01202123', '03403234', '00000340'] }, // dmc 52
    'onpa': { pal: ['#00000000', '#105952ff', '#19827bff', '#219e94ff', '#29beb5ff'], rows: ['01000000', '20100100', '30202010', '40303020', '30202010', '20101010', '10100100', '01000000'] }, // dmc 15
    'onpu': { pal: ['#00000000', '#e6d78cff', '#ceaa10ff', '#efc208ff', '#b59208ff', '#f7efd6ff'], rows: ['00001000', '00002330', '00002443', '00004003', '03224002', '35134020', '41324000', '04440000'] }, // dmc 61
    'punch': { pal: ['#00000000', '#840400ff', '#e65552ff', '#de4542ff', '#ce0400ff', '#ad0808ff', '#4a0c08ff', '#7b0400ff', '#f7f3f7ff'], rows: ['00000000', '01111000', '12334100', '14555461', '17664481', '16445781', '01111161', '00000000'] }, // dmc 7
    'sumi': { pal: ['#00000000', '#ce5542ff', '#c51c00ff', '#de7563ff', '#c52d10ff', '#9c1c08ff', '#731408ff', '#521008ff'], rows: ['01220000', '13122000', '41425000', '24255000', '02566000', '00067700', '00000060', '00000000'] }, // dmc 46
    'sumi2': { pal: ['#00000000', '#52514aff', '#423d3aff', '#4a1808ff', '#313129ff', '#521408ff', '#7b1408ff', '#3a3d3aff'], rows: ['00111110', '01222231', '12244443', '22405436', '24400560', '04450000', '00335607', '00000000'] }, // dmc 19
    'sumi3': { pal: ['#00000000', '#423d3aff', '#313129ff', '#191819ff'], rows: ['00111100', '01122210', '12233321', '12333332', '23323332', '23332220', '02333000', '00333303'] }, // dmc 73
    'sword-t': { pal: ['#00000000', '#424542ff', '#52555aff', '#deebefff', '#c5dfe6ff', '#292d29ff'], rows: ['00000000', '00000100', '22222111', '02344155', '00222500', '00000500', '00000000', '00000000'] }, // dmc 83
    'tama2': { pal: ['#00000000', '#73b2d6ff', '#bddfefff', '#94cee6ff', '#ffffffff', '#d6e7f7ff', '#5296b5ff'], rows: ['00000000', '00111000', '01223100', '12425310', '12254360', '13544360', '06333600', '00666000'] }, // dmc 56
    'thunder': { pal: ['#00000000', '#f7ff00ff', '#c5ca08ff'], rows: ['00000001', '00010011', '00110112', '01121120', '11221200', '12022000', '20020000', '00000000'] }, // dmc 5
    'thunder2': { pal: ['#00000000', '#f7ff00ff', '#c5ca08ff', '#f7f79cff'], rows: ['00012220', '00012000', '03312000', '01222000', '01200000', '32200000', '20000000', '00000000'] }, // dmc 82
    'thunder3': { pal: ['#00000000', '#f7f79cff', '#f7ff00ff', '#c5ca08ff'], rows: ['00000123', '00001230', '00012300', '00122223', '00001230', '00012300', '00223000', '02230000'] }, // dmc 58
    'time': { pal: ['#00000000', '#d6b631ff', '#a58a19ff', '#635919ff'], rows: ['00122000', '00230000', '00302000', '00000200', '00000030', '00000300', '00012000', '00023000'] }, // dmc 108
    'toge': { pal: ['#00000000', '#a50c4aff', '#bd1452ff', '#ad1c73ff', '#a50000ff', '#bd0400ff'], rows: ['00011230', '04512000', '00000000', '45112000', '00011230', '00000000', '04512000', '00011230'] }, // dmc 49
    'virus': { pal: ['#00000000', '#4aa284ff', '#31755aff', '#6bba9cff', '#319273ff', '#29755aff'], rows: ['01001010', '12022021', '00200200', '12034020', '02045021', '00200200', '12022021', '01010010'] }, // dmc 37
    'yari': { pal: ['#00000000', '#ad397bff', '#94286bff', '#7b1c52ff'], rows: ['00000000', '00000000', '11100000', '00120000', '12322333', '00130000', '12300000', '00000000'] }, // dmc 47
    // Published うんち silhouette, coloured like DMC sprite 533 (field pile).
    'un': { pal: ['#00000000', '#6b5931ff', '#ded7ceff'], rows: ['00000000', '01000000', '00100010', '01001001', '00011010', '00101100', '01012210', '01111110'] },
  };

  var Items = root.VpetItems;
  if (Items && Items.ITEMS) {
    var n;
    for (n in DOTS) {
      var col = COLOR[n];
      if (col) {
        Items.ITEMS['atk_' + n] = { w: 8, h: 8, pal: col.pal, frames: { idle0: col.rows }, src: 'official-dmc-color' };
      } else {
        Items.ITEMS['atk_' + n] = { w: 8, h: 8, pal: ['#00000000', INK], frames: { idle0: DOTS[n] }, src: 'official-waza' };
      }
    }
  }
  function pick(id, family, variant) {
    var rec = BY[id];
    if (!rec) return null;
    if (family === 'dm20') {
      if (variant === 'weak' && rec.dm20Weak) return rec.dm20Weak;
      return rec.dm20 || rec.brick || rec.pen || rec.other || null;
    }
    if ((family === 'pendulum' || family === 'pen20') && rec.pen) return rec.pen;
    if (family !== 'pendulum' && family !== 'pen20' && rec.brick) return rec.brick;
    return rec.brick || rec.pen || rec.other || null;
  }
  function itemFor(id, family, variant) {
    var n = pick(id, family, variant);
    return n ? ('atk_' + n) : null;
  }
  var api = { DOTS: DOTS, BY: BY, pick: pick, itemFor: itemFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.VpetAttack = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
