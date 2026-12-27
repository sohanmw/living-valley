import { X, Z, pts } from '../core/math.js';

export const PAVED = 33;

export const RAW_RIVER = '1180,150 1175,185 1090,195 1030,215 1000,255 975,300 925,345 925,400 950,445 965,500 930,540 895,575 850,610 790,650 720,690 650,700 560,705 480,720 450,760 420,810 370,850 340,900 355,970 310,1030 250,1100';

export const RAW_ROADS = [
  /* town streets */
  '330,450 360,400 420,330 470,300 530,240 610,215 640,245 660,290 730,295 800,265 850,285 865,340 870,420 870,460 860,550 800,555 720,570 640,575 560,560 520,520 500,470 440,430 420,390 420,330',
  '440,430 430,360 470,300',
  '500,470 560,450 600,450 670,450 790,450 870,440',
  '600,450 600,380 590,290 610,215',
  '660,290 660,370 670,450',
  '800,265 790,340 790,450',
  '520,520 640,510 720,510 800,505 860,550',
  '720,450 720,570',
  '560,450 560,560',
  '640,575 620,660 520,670 450,660 400,620 360,620',
  '330,450 300,470 340,540 360,580',
  '420,390 360,400',
  '500,470 440,560 360,580',
  '360,580 270,580 180,575 100,600',
  '360,580 370,660 390,740',
  '560,560 520,610 440,590 360,580',
  /* suburbs */
  '100,600 60,660 50,740 60,840 120,850 190,820 215,790 215,760',
  '60,740 120,750 180,765 270,750 370,740 390,740',
  '100,600 130,650 190,640 270,630 360,620',
  '190,640 180,700 180,765',
  '270,630 270,750',
  '130,650 110,690 120,750',
  /* bridges and east side */
  '870,420 915,428 985,430',
  /* tarmac out to both ends of the dam road */
  '800,265 850,235 910,225 985,242 1060,262 1110,300',
  '860,550 915,562 965,590 990,610',
  '985,430 1000,500 990,610',
  /* industry: the avenue, two cross streets and the depot road */
  '1110,300 1150,350 1172,390 1180,420 1180,545 1180,628 1168,682 1140,720',
  '985,430 1040,422 1110,420 1180,420',
  '1000,500 1050,538 1110,546 1180,545',
  '1240,860 1200,895 1120,915',
  /* station approach */
  '990,610 1200,630 1240,600 1290,566 1346,558',
  /* link roads from the two highway exits (sweeping south to z=134 interchanges) */
  '965,590 920,650 845,695 765,735 732,800 724,890 724,1019 724,1139',
  '990,610 1060,660 1140,720 1200,800 1245,865 1264,925 1264,1019 1264,1139',
  '390,740 420,770 480,790',
  /* country tracks */
  '480,790 570,790 650,745 690,750 770,725',
  '690,750 640,800 660,860 670,900',
  '670,900 620,940 520,950 440,1010',
  '670,900 724,930',
  '1264,920 1285,875 1310,830',
  '1310,830 1400,800 1400,650 1350,590',
  '480,790 440,830 390,870 300,900 200,960 130,1000',
  '960,180 900,110 820,70 700,60 640,90 610,140 570,190 530,240',
  '570,190 480,200 400,190 330,160 270,150 215,140',
  '640,90 720,130 770,140 850,150 910,225',
  '330,450 250,400 200,330 140,270 60,275 50,330 90,360 40,460 40,520 100,600',
  '250,400 235,470 200,512 180,515',
  '1274,225 1310,215 1400,225'
];

export const PEAKS = [
  [90, 60, 190, 30], [220, 130, 150, 24], [300, 230, 110, 14], [20, 330, 90, 13],
  [295, 350, 70, 10], [175, 450, 120, 9, 0.55], [960, 40, 110, 18], [1100, 70, 120, 15],
  [1390, 130, 160, 24], [1330, 40, 110, 18], [560, 180, 50, 6], [915, 290, 65, 9],
  [1240, 255, 75, 10], [1340, 640, 70, 10], [1150, 860, 170, 13], [1300, 820, 100, 11, 0.5],
  [1130, 950, 120, 11], [140, 940, 70, 7], [920, 710, 50, 4], [30, 120, 110, 20]
].map(p => [X(p[0]), Z(p[1]), p[2] / 4, p[3], p[4] || 0.15]);

export const SHOPS = ['BAKERY', 'CAFÉ', 'BOOKS', 'FLORIST', 'PHARMACY', 'TAILOR', 'GROCER', 'CLOCKS'];

export const INITIAL_FIELDS = [
  [735, 93, 22, 10, '#c2a24a'],
  [835, 122, 14, 8, '#cdb055'],
  [886, 176, 27, 13, '#bf9b42'],
  [790, 800, 27, 17, '#bc9644'],
  [914, 778, 26, 16, '#87944a'],
  [884, 852, 25, 14, '#b69446'],
  [730, 1005, 24, 13, '#b59240']
];

export const PLACES = {
  'the town square': [730, 455],
  'the old monastery': [182, 515],
  'the radio station': [215, 140],
  'the dam': [985, 242],
  'the factory yard': [1100, 500],
  'the north farm': [770, 140],
  'the south fields': [800, 740],
  'the ranger camp': [670, 900],
  'the castle ruins': [1310, 830],
  'the river bridge': [640, 690],
  'the market street': [640, 510],
  'home in Blossom Lanes': [130, 650],
  'home by the orchard': [60, 740],
  'home on Hill Road': [270, 630],
  'home in the old town': [560, 450]
};

export const WHO = [
  ['Arthur', 'clock repairer', 'the market street'],
  ['Clara', 'museum guide', 'the old monastery'],
  ['Theo', 'radio host', 'the radio station'],
  ['Rachel', 'dam engineer', 'the dam'],
  ['Marcus', 'crane operator', 'the factory yard'],
  ['Hannah', 'farmer', 'the north farm'],
  ['George', 'beekeeper', 'the south fields'],
  ['Elena', 'ranger', 'the ranger camp'],
  ['Sam', 'archaeologist', 'the castle ruins'],
  ['Charlotte', 'baker', 'the town square'],
  ['Jonas', 'ferry historian', 'the river bridge'],
  ['Emily', 'teacher', 'the town square'],
  ['Oscar', 'machinist', 'the factory yard'],
  ['Maya', 'photographer', 'the river bridge'],
  ['Oliver', 'postman', 'the market street'],
  ['Grace', 'florist', 'the market street'],
  ['Victor', 'night watchman', 'the dam'],
  ['Sofia', 'doctor', 'the town square']
];

export const INDOOR_JOBS = ['clock repairer', 'museum guide', 'radio host', 'teacher', 'machinist', 'doctor', 'baker', 'florist'];

export const MARKS_DATA = [
  ['Valley station', 1360, 562, 14, 'The valley\u2019s railway station. A passenger train calls here, waits a little, and heads on beyond the hills.'],
  ['The highway', 724, 1079, 14, 'The divided expressway linking the valley to the outside world, with two roundabout interchanges.'],
  ['Town Hall', 730, 380, 18, 'The green dome marks the heart of the valley. The council still argues here about the fountain.'],
  ['Monastery', 180, 440, 20, 'Built on the crag three centuries ago. Its bell tower can be heard across the town.'],
  ['Radio station', 206, 95, 30, 'Valley FM broadcasts from here. On clear nights the signal reaches far past the mountains.'],
  ['Valley Dam', 1170, 115, 16, 'It holds the reservoir and powers every lamp in town.'],
  ['Food park', 1070, 485, 22, 'Tea, rice, milk and bread are processed here.'],
  ['Timber yard', 1006, 722, 22, 'Logs come in, planks and furniture go out.'],
  ['Workers\u2019 hub', 1277, 693, 22, 'Canteen, clinic, training centre and shops, close to the station.'],
  ['Lorry depot', 1140, 930, 20, 'Lorries park, refuel and get repaired here.'],
  ['Steel mill', 1250, 378, 22, 'Scrap and ore go in, steel coils come out.'],
  ['Cement plant', 1225, 495, 22, 'Silos, a kiln and a tall preheater tower.'],
  ['Lanka Apparel', 1150, 668, 20, 'A garment factory: its saw-tooth roof lets daylight onto the sewing floor.'],
  ['Industrial yard', 1200, 450, 20, 'Containers arrive by rail and leave by road.'],
  ['Blossom Lanes', 190, 690, 10, 'Quiet curved streets, small gardens and pink trees.'],
  ['North farm', 800, 120, 12, 'Golden fields and an old red barn.'],
  ['Ranger camp', 670, 890, 10, 'Rangers watch the southern forest from here.'],
  ['Castle ruins', 1305, 815, 18, 'Only broken towers remain. People say the cellar was never found.']
];

export const TIME_PRESETS = [
  { label: 'Dawn', clock: 6.2 },
  { label: 'Day', clock: 11.5 },
  { label: 'Sunset', clock: 18.2 },
  { label: 'Night', clock: 22.5 }
];

export const WEATHER_LABELS = ['Sunny', 'Overcast', 'Storm'];
