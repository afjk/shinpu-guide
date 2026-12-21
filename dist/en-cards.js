// Companion to points.js, dialogue.js (history) and topic-questions.js.
// Each stable card ID has a question for the visitor and a spoken answer.
(() => {
  'use strict';
  if (window.guideLang !== 'en') return;

  const history = {
    intro: [
      'What was Shinpu Castle like?',
      'Takeda Katsuyori built Shinpu Castle in Nirasaki, Yamanashi. Look for the cliffs to the west and the moat guarding the southern entrance.'
    ],
    who: [
      'Who built Shinpu Castle?',
      'Takeda Katsuyori built it. He moved his headquarters here to Nirasaki from Kofu, where his father Shingen had ruled before him.'
    ],
    when: [
      'When did Katsuyori move in?',
      'It was 1581, near the end of the Warring States period. Katsuyori moved in on the 24th day of the twelfth month, while the castle was still under construction.'
    ],
    duration: [
      'How long did Katsuyori stay?',
      'Katsuyori lived here for only about 70 days. By the third month of the following year, he had already left the castle.'
    ],
    end: [
      'Why did Katsuyori leave?',
      'The Oda army was closing in. On the third day of the third month of 1582, Katsuyori set fire to his own castle and withdrew.'
    ],
    fate: [
      'What became of Katsuyori?',
      'Eight days after leaving the castle, Katsuyori, his wife and his son Nobukatsu took their own lives at Tano, in what is now Koshu City. It was the eleventh day of the third month of 1582.'
    ],
    later: [
      'Who used the castle next?',
      'Later in 1582, Tokugawa Ieyasu used the castle as his headquarters in his campaign against the Hojo clan.'
    ],
    why: [
      'Why build here in Nirasaki?',
      'Katsuyori wanted a strong defensive position for his new headquarters. On the west side, cliffs drop steeply toward the Kamanashi River.'
    ],
    name: [
      'What does Shinpu mean?',
      'Shinpu means “new capital,” the new center of the domain. The old center was in Kofu.'
    ],
    how: [
      'How was the castle built?',
      'The builders cut into the hillside and piled up earth to make level areas, then surrounded them with moats and earthen walls. You can still read the castle layout in the shape of the land.'
    ],
    look: [
      'How do the moats differ?',
      'Look down at the Crescent Moat in the south, then at the two outworks in the north. Notice the sweeping curve in the south and the straight lines in the north.'
    ],
    where: [
      'Where is Shinpu Castle?',
      'The castle is in Nirasaki, Yamanashi Prefecture. It sits on a hill about 524 meters above sea level, at the southern end of the Shichiriiwa Plateau.'
    ],
    excavation: [
      'What did archaeologists find?',
      'Archaeologists found musket balls and old coins, along with a tea mill and an iron cooking pot. Those last two give us a glimpse of everyday life here.'
    ],
    size: [
      'How big is the historic site?',
      'The designated National Historic Site covers about 258,000 square meters, or roughly 26 hectares.'
    ],
    wall: [
      'What is an earthen rampart?',
      'An earthen rampart is a wall of piled earth. Together with a moat, it made a much harder obstacle for attackers to cross.'
    ],
    bailey: [
      'What is a bailey?',
      'A bailey is an area of a castle enclosed by moats or walls of earth. The Main Bailey and Second Bailey are two examples here.'
    ],
    moat: [
      'Do all moats hold water?',
      'A moat is a ditch dug to block an enemy’s advance. Some moats held water, while others were deliberately kept dry.'
    ],
    outwork: [
      'What do the outworks look like?',
      'Look for two projections of earth reaching out toward the northern moat. Shinpu Castle has one on the east side and one on the west.'
    ],
    gate: [
      'What is a koguchi?',
      'A koguchi is the entrance to a castle or one of its baileys. Since attackers could use it too, the builders took special care to defend it.'
    ]
  };

  // Keep the map numbers fixed. The short name labels the pin, and the
  // romanized Japanese name lets visitors match it to signs on site.
  const sites = {
    1: {
      name: 'Main Bailey', kana: 'Honmaru',
      aliases: ['hon maru', 'main enclosure', 'central bailey', 'inner bailey', 'summit'],
      intro: [
        'What was the Main Bailey?',
        'The Main Bailey spreads across the hilltop. This was the heart of Takeda Katsuyori’s castle.'
      ],
      detail: [
        'What turned up at the north gate?',
        'At the northern entrance, archaeologists uncovered stones that supported the gateposts. They measured about 60 centimeters on each side.'
      ],
      why: [
        'Why put it on the hilltop?',
        'Anyone attacking the castle had to climb the slopes. The Shichiriiwa Cliffs were an especially strong barrier on the west side.'
      ],
      look: [
        'How can I see its full extent?',
        'Tilt the map a little to see the hill from the side. Look how much level ground the builders made at the top.'
      ]
    },
    2: {
      name: 'Second Bailey', kana: 'Ninomaru',
      aliases: ['ni no maru', 'ni-no-maru', 'second enclosure', 'secondary bailey'],
      intro: [
        'What lies beyond the Second Bailey?',
        'The square just west of the Main Bailey is the Second Bailey. Just beyond it are the Shichiriiwa Cliffs.'
      ],
      detail: [
        'How wide is the Second Bailey?',
        'Each side measures about 54 meters. It looks quite small beside the Main Bailey, which stretches much farther from north to south.'
      ],
      why: [
        'What if an attack came from the west?',
        'Attackers coming from the west would face the cliffs first, then the Second Bailey. They still had to reach the Main Bailey beyond it.'
      ],
      look: [
        'How does the ground change?',
        'Follow the land west from the Main Bailey across the Second Bailey. Watch how the ground drops away at the cliffs.'
      ]
    },
    3: {
      name: 'West Third Bailey', kana: 'Nishi Sannomaru',
      aliases: ['nishi san no maru', 'nishi san-no-maru', 'nishisannomaru', 'west sannomaru', 'western third bailey', 'west bailey', 'west third enclosure'],
      intro: [
        'What shape is the West Third Bailey?',
        'South of the Main Bailey, the Third Bailey splits into east and west halves. This western half is a long, narrow rectangle running north to south.'
      ],
      detail: [
        'How high is the northwest terrace?',
        'The bailey measures about 40 meters east to west and 80 meters north to south. A terrace in its northwest corner rises another 4 meters or so.'
      ],
      why: [
        'What divided the Third Bailey?',
        'The builders piled up earth to form a wall down the middle. A wall like this is called an earthen rampart.'
      ],
      look: [
        'How do the two halves differ?',
        'Look straight down and compare this side with the East Third Bailey. The western half stays about the same width, while the eastern half widens toward the north.'
      ]
    },
    4: {
      name: 'Main Gate', kana: 'Otemon',
      aliases: ['ote mon', 'ote-mon', 'otemon gate', 'ote gate', 'ootemon', 'south gate', 'southern gate', 'front gate', 'main entrance'],
      intro: [
        'What stood in front of the Main Gate?',
        'This is where the main entrance stood on the south side of the castle. Look for a rounded mound of earth and a moat in front of the old gate site.'
      ],
      detail: [
        'What is a masugata?',
        'Earthen walls enclosed a square space at the entrance. It was called a masugata because it looked like a square measuring box, or masu.'
      ],
      why: [
        'Could attackers go straight in?',
        'A gateway was a weak point because people had to pass through it. The moat and earthen walls kept attackers from charging straight at the gate.'
      ],
      look: [
        'What would you pass on the way in?',
        'Trace the approach on the map from the outside in. First comes the Crescent Moat, then the Round Bastion, then the Main Gate.'
      ]
    },
    5: {
      name: 'Round Bastion', kana: 'Maru Umadashi',
      aliases: ['maru-umadashi', 'maruumadashi', 'umadashi', 'semicircular bastion', 'round earthwork', 'round mound', 'round barbican', 'semicircular earthwork'],
      intro: [
        'How was the Round Bastion built?',
        'The Round Bastion projects in a semicircle in front of the southern entrance. The builders piled up earth and dug a moat around the outside of the curve.'
      ],
      detail: [
        'Which mountains can I see?',
        'On a clear day, you may catch a glimpse of Mount Fuji from the Round Bastion. The Yatsugatake Mountains rise in the opposite direction.'
      ],
      why: [
        'Why block the direct approach?',
        'The bastion forced attackers to go around to the left or right. That narrowed down the places the defenders had to watch.'
      ],
      look: [
        'Can I spot the old way in?',
        'Look closely at both ends of the Round Bastion on the map. Where do you think people coming from outside the castle would have passed?'
      ]
    },
    6: {
      name: 'Crescent Moat', kana: 'Mikazukibori',
      aliases: ['mikazuki bori', 'mikazuki-bori', 'mikazuki hori', 'mikazuki moat', 'crescent ditch', 'curved moat', 'crescent shaped moat', 'crescent-shaped moat'],
      intro: [
        'Was there water in the moat?',
        'This curved hollow is the Crescent Moat. It was a dry moat, dug deep into the ground and left without water.'
      ],
      detail: [
        'How far below the bastion is it?',
        'From the Round Bastion, it’s a drop of about 10 meters to the moat below. That’s hard to picture on a flat map.'
      ],
      why: [
        'Why does the moat curve?',
        'The moat follows the curve of the Round Bastion inside it. Attackers heading for the gate had to go around to one side or the other.'
      ],
      look: [
        'How do the moat and mound fit?',
        'Look down from an angle and compare the hollow with the mound just inside it. Both curve in the same direction.'
      ]
    },
    7: {
      name: 'Rear Bailey', kana: 'Karamete no Kuruwa',
      aliases: ['karamete no kuruwa', 'karamete-no-kuruwa', 'karamete kuruwa', 'karamete', 'rear enclosure', 'back bailey'],
      intro: [
        'What borders the Rear Bailey?',
        'The long, narrow enclosure in the northwest of the castle is the Rear Bailey. Its western end faces the Shichiriiwa Cliffs.'
      ],
      detail: [
        'How long and narrow is it?',
        'It stretches about 100 meters east to west and only 25 meters north to south. That makes it about four times as long as it is wide.'
      ],
      why: [
        'What guarded the other sides?',
        'A water moat lay to the north, and a dry moat ran from the east around to the south. Those ditches made the sides without cliffs hard to cross, too.'
      ],
      look: [
        'Is it connected to the summit?',
        'Notice the gap between the Rear Bailey and the hilltop. The moats set this enclosure apart, almost like an island.'
      ]
    },
    8: {
      name: 'East Outwork', kana: 'Higashi Dekamae',
      aliases: ['higashi-dekamae', 'higashidekamae', 'higashi degamae', 'east dekamae', 'eastern outwork', 'east projection'],
      intro: [
        'Where is the East Outwork?',
        'Two fingers of land reach toward the moat on the north side of the castle. The one to the east is the East Outwork.'
      ],
      detail: [
        'How big is the East Outwork?',
        'The city’s survey puts it at about 20 meters wide and 45 meters long from north to south. The top is flat.'
      ],
      why: [
        'What was the East Outwork for?',
        'One theory is that it helped defend the castle. Another is that it held back water in the moat. We still don’t know for sure.'
      ],
      look: [
        'What do the outworks have in common?',
        'Look down from above and compare this outwork with the one to the west. Both reach out toward the moat.'
      ]
    },
    9: {
      name: 'West Outwork', kana: 'Nishi Dekamae',
      aliases: ['nishi-dekamae', 'nishidekamae', 'nishi degamae', 'west dekamae', 'western outwork', 'west projection'],
      intro: [
        'How does the West Outwork differ?',
        'Of the two outworks projecting into the northern moat, this one is on the west. It has a slimmer shape than the East Outwork.'
      ],
      detail: [
        'What remains at its base?',
        'The city’s survey puts it at about 10 meters wide and 40 meters long. The original bedrock remains at its base.'
      ],
      why: [
        'What was the West Outwork for?',
        'Did it control the flow of water like a sluice gate, or was it a defensive position? Its purpose is still a mystery.'
      ],
      look: [
        'What lies between the outworks?',
        'Follow the northern moat from the West Outwork to the East Outwork. The moat runs all the way between them.'
      ]
    },
    10: {
      name: 'Northwest Gate', kana: 'Inuimon',
      aliases: ['inui mon', 'inui-mon', 'inui gate', 'inuimon gate', 'north west gate', 'northwestern gate', 'rear gate', 'back gate', 'karamete gate'],
      intro: [
        'What did the Northwest Gate guard?',
        'The Northwest Gate stood at the end of a passage between the water moat and the cliffs. It guarded the northwestern entrance to the castle.'
      ],
      detail: [
        'What was found at the Northwest Gate?',
        'Archaeologists found six stones that supported the inner gate. They also uncovered charred wood and nails nearby.'
      ],
      why: [
        'What does Inui mean?',
        'Inui is an old Japanese word for northwest. Zoom out to see how well the gate’s name matches its position.'
      ],
      look: [
        'Where was the path to the gate?',
        'Look down at the gate site from a slight angle. A narrow passage runs between the cliffs to the west and the remains of the water moat to the east.'
      ]
    },
    11: {
      name: 'Fujitake Shrine', kana: 'Fujitake Jinja',
      aliases: ['fujitake', 'fuji take shrine', 'fujitake-jinja', 'fujitakejinja', 'shinpu shrine', 'shrine'],
      intro: [
        'Who is honored at Fujitake Shrine?',
        'Fujitake Shrine stands close to the Main Bailey. Takeda Katsuyori, who built Shinpu Castle, is among those honored here.'
      ],
      detail: [
        'Who had the shrine rebuilt?',
        'Shrine tradition says that Katsuyori first enshrined the castle’s guardian deity here. After the shrine burned down with the castle, Tokugawa Ieyasu is said to have ordered its rebuilding.'
      ],
      why: [
        'Where does the name Fujitake come from?',
        'Two estates, Fujii and Takeda, were once visible from here. The shrine’s name is said to combine the first character of each name, Fuji and Take.'
      ],
      look: [
        'How high up is the shrine?',
        'Look at the markers for the Main Bailey and the shrine together. Notice how far above the foot of the hill they sit.'
      ]
    },
    12: {
      name: 'Shichiriiwa Cliffs', kana: 'Shichiriiwa',
      aliases: ['shichiri iwa', 'shichiri-iwa', 'shichiriiwa plateau', 'shichiriwa', 'western cliffs', 'west cliffs', 'cliffs', 'cliff'],
      intro: [
        'How far do the cliffs stretch?',
        'The Shichiriiwa Cliffs form a sheer drop along the west side of the castle. They stretch about 30 kilometers from Nirasaki into Nagano Prefecture.'
      ],
      detail: [
        'What sits on top of the plateau?',
        'More than a hundred small hills called nagareyama dot the plateau. Shinpu Castle stands on one of them, Nishinomori.'
      ],
      why: [
        'How did the cliffs form?',
        'Rock and soil from a massive landslide in the Yatsugatake Mountains formed the plateau. The Kamanashi and Shio rivers then carved away its sides.'
      ],
      look: [
        'How did the cliffs protect the castle?',
        'Rotate the map to see the western slope from the side. Imagine trying to climb it, and you’ll see how the cliffs served as a vast natural wall.'
      ]
    },
    13: {
      name: 'East Third Bailey', kana: 'Higashi Sannomaru',
      aliases: ['higashi san no maru', 'higashi san-no-maru', 'higashisannomaru', 'east sannomaru', 'eastern third bailey', 'east bailey', 'east third enclosure'],
      intro: [
        'What shape is the East Third Bailey?',
        'The East Third Bailey lies near the southern entrance. Unlike the West Third Bailey next door, it widens toward the north, forming a trapezoid.'
      ],
      detail: [
        'What was in the northwest corner?',
        'Archaeologists found a channel lined with stone on both sides in the northwest corner. It measures about 1 to 2 meters across.'
      ],
      why: [
        'What was the stone channel for?',
        'Water seems to have sprung up when the builders cut into the hillside to level the ground. They probably built the stone channel to drain it away.'
      ],
      look: [
        'How wide are the two ends?',
        'Look straight down at the northern and southern ends. The city measured about 80 meters across the north and 40 across the south. That makes the north end twice as wide.'
      ]
    },
    14: {
      name: 'Belt Bailey', kana: 'Obiguruwa',
      aliases: ['obi guruwa', 'obi-guruwa', 'obi kuruwa', 'obikuruwa', 'belt enclosure', 'belt-shaped bailey'],
      intro: [
        'Why call it the Belt Bailey?',
        'A narrow strip of level ground runs along the foot of the hill from the north to the east. It wraps around the hill like a belt, giving the Belt Bailey its name.'
      ],
      detail: [
        'How high was the wall by the moat?',
        'On the north side, the bailey is about 10 to 15 meters wide. An earthen rampart about 2 meters high ran along its edge facing the moat.'
      ],
      why: [
        'How did the Belt Bailey help?',
        'Defenders could move along the foot of the hill. Attackers who made it across the moat still faced a wall of earth.'
      ],
      look: [
        'What projects from the Belt Bailey?',
        'Trace the northern foot of the hill from above. The two projections extending from the Belt Bailey are the East and West Outworks.'
      ]
    },
    15: {
      name: 'Well Site', kana: 'Ido Ato',
      aliases: ['ido-ato', 'idoato', 'old well', 'well'],
      intro: [
        'Where was the well?',
        'Look for a bowl-shaped hollow between the Northwest Gate and the Second Bailey. This is thought to be the site of a well.'
      ],
      detail: [
        'Did the dig reach the bottom?',
        'Even after digging down 4 meters, archaeologists hadn’t reached the bottom. We still don’t know the full depth.'
      ],
      why: [
        'How did water collect here?',
        'When it rained, where would the water go? The hollow probably collected both rainwater and water seeping out of the slope.'
      ],
      look: [
        'How wide is the hollow?',
        'Trace the rim of the hollow on the map. It’s about 25 meters across, with an earthen rampart around part of the edge.'
      ]
    }
  };

  const questions = {};
  const cards = {};
  function addCards(pin, pairs) {
    for (const [key, [question, answer]] of Object.entries(pairs)) {
      const id = pin + '.' + key;
      questions[id] = question;
      cards[id] = answer;
    }
  }
  addCards(0, history);
  window.points = window.points.map((point, index) => {
    const { name, kana, aliases, ...pairs } = sites[index + 1];
    addCards(index + 1, pairs);
    const localized = { ...point, name, kana, aliases };
    for (const [key, [, answer]] of Object.entries(pairs)) localized[key] = answer;
    return localized;
  });
  window.shinpuQuestions = questions;
  window.englishCards = cards;
})();
