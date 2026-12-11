const bank = (id, text, tiers) => ({ id, text, answers: Object.entries(tiers).flatMap(([tier, list]) => list.split('|').map(entry => {
  const [answer, ...aliases] = entry.split('/');
  return { answer, tier, aliases };
})) });

export const PARTY_BANK = [
  bank('fruit', 'Name a fruit', {
    plankton: 'Apple|Banana|Orange|Strawberry|Grape/grapes|Watermelon|Mango|Pineapple',
    schooler: 'Peach|Pear|Cherry/cherries|Blueberry/blueberries|Kiwi/kiwifruit|Lemon|Raspberry|Plum|Lime|Coconut|Papaya|Pomegranate|Cantaloupe|Apricot|Grapefruit|Fig|Avocado|Honeydew',
    rare: 'Nectarine|Passion fruit|Guava|Lychee/litchi|Dragon fruit/pitaya|Persimmon|Cranberry|Blackberry|Tangerine|Clementine|Date|Kumquat|Gooseberry|Quince|Starfruit/carambola',
    deepcut: 'Durian|Jackfruit|Rambutan|Mangosteen|Loquat|Feijoa|Tamarind|Soursop|Longan|Cherimoya|Ugli fruit|Salak/snake fruit|Medlar|Pawpaw',
    krillion: 'Jabuticaba|Ackee|Cloudberry|Miracle fruit/miracle berry|Santol|Bilberry|Yuzu|Buddha’s hand/buddhas hand|Marang|Horned melon/kiwano',
  }),
  bank('africa', 'Name a country in Africa', {
    plankton: 'Egypt|Nigeria|South Africa|Kenya|Morocco|Ethiopia',
    schooler: 'Ghana|Algeria|Tanzania|Uganda|Somalia|Libya|Sudan|Zimbabwe|Madagascar|Senegal|Tunisia|Rwanda|Cameroon|Congo/republic of the congo|Democratic Republic of the Congo/drc/dr congo',
    rare: 'Angola|Mozambique|Zambia|Namibia|Botswana|Mali|Niger|Chad|Ivory Coast/cote divoire|Liberia|Sierra Leone|Malawi|Eritrea|Burkina Faso',
    deepcut: 'Benin|Togo|Gabon|Guinea|Mauritania|Lesotho|Eswatini/swaziland|Burundi|Djibouti|South Sudan|Central African Republic|Gambia/the gambia|Mauritius|Seychelles|Cape Verde/cabo verde',
    krillion: 'Equatorial Guinea|Guinea-Bissau|Comoros|São Tomé and Príncipe/sao tome and principe/sao tome',
  }),
  bank('sea', 'Name a sea creature', {
    plankton: 'Shark|Whale|Dolphin|Octopus|Jellyfish|Crab|Starfish/sea star',
    schooler: 'Squid|Lobster|Shrimp/prawn|Seahorse|Sea turtle/turtle|Clownfish|Stingray/ray|Seal|Orca/killer whale|Eel|Sea urchin|Clam|Oyster|Krill',
    rare: 'Manta ray|Pufferfish/puffer/blowfish|Narwhal|Walrus|Barracuda|Swordfish|Anglerfish|Hammerhead|Coral|Sea lion|Manatee|Sea anemone/anemone|Mussel|Scallop|Plankton',
    deepcut: 'Nudibranch|Sea cucumber|Cuttlefish|Barreleye|Sunfish/mola|Dugong|Lionfish|Moray eel|Nautilus|Sea pen|Oarfish|Sea slug|Horseshoe crab|Sea sponge/sponge',
    krillion: 'Vampire squid|Blobfish|Gulper eel|Sea angel|Siphonophore|Comb jelly/ctenophore|Frilled shark|Coelacanth|Goblin shark|Pyrosome',
  }),
  bank('dog', 'Name a breed of dog', {
    plankton: 'Labrador/lab/labrador retriever|Golden Retriever|German Shepherd|Poodle|Bulldog|Chihuahua|Beagle',
    schooler: 'Husky/siberian husky|Pug|Dachshund|Rottweiler|Boxer|Corgi|Great Dane|Pit Bull/pitbull|Border Collie|Shih Tzu|Yorkshire Terrier/yorkie|Dalmatian|French Bulldog/frenchie|Doberman',
    rare: 'Greyhound|Bernese Mountain Dog|Saint Bernard|Mastiff|Pomeranian|Cocker Spaniel|Maltese|Shiba Inu|Akita|Chow Chow|Bloodhound|Whippet|Samoyed|Australian Shepherd|Basset Hound',
    deepcut: 'Weimaraner|Vizsla|Basenji|Rhodesian Ridgeback|Newfoundland|Papillon|Bichon Frise|Schnauzer|Shar Pei|Afghan Hound|Bull Terrier|Borzoi|Malamute/alaskan malamute',
    krillion: 'Xoloitzcuintli/xolo|Komondor|Puli|Otterhound|Lagotto Romagnolo|Azawakh|Catahoula|Lundehund|Bergamasco|Kooikerhondje',
  }),
  bank('instrument', 'Name a musical instrument', {
    plankton: 'Guitar|Piano|Drums/drum|Violin|Flute|Trumpet',
    schooler: 'Saxophone/sax|Cello|Bass/bass guitar|Clarinet|Harp|Trombone|Ukulele|Harmonica|Keyboard|Tuba|Xylophone|Banjo|Accordion',
    rare: 'Oboe|Bassoon|Viola|French Horn/horn|Double bass|Tambourine|Triangle|Mandolin|Bagpipes|Organ|Cymbals|Recorder|Piccolo|Harpsichord|Glockenspiel',
    deepcut: 'Sitar|Didgeridoo|Theremin|Marimba|Vibraphone|Kazoo|Bongos|Steel drum/steelpan|Lute|Zither|Dulcimer|Ocarina|Euphonium|Cowbell|Sousaphone',
    krillion: 'Hurdy-gurdy/hurdy gurdy|Erhu|Kalimba|Celesta|Shamisen|Ondes Martenot|Glass harmonica|Nyckelharpa|Bandoneon|Hang/handpan',
  }),
  bank('veg', 'Name a vegetable', {
    plankton: 'Carrot|Broccoli|Potato|Lettuce|Tomato|Onion|Corn',
    schooler: 'Spinach|Cucumber|Pepper/bell pepper|Celery|Cabbage|Peas/pea|Green beans/beans|Cauliflower|Zucchini/courgette|Mushroom|Garlic|Kale|Asparagus|Eggplant/aubergine|Sweet potato',
    rare: 'Brussels sprouts|Beetroot/beet|Radish|Artichoke|Leek|Squash|Pumpkin|Turnip|Okra|Bok choy|Parsnip|Yam|Shallot|Arugula/rocket|Edamame',
    deepcut: 'Kohlrabi|Rutabaga/swede|Fennel|Chard/swiss chard|Jicama|Celeriac|Endive|Watercress|Daikon|Collard greens/collards|Bamboo shoots|Taro|Radicchio',
    krillion: 'Salsify|Romanesco|Fiddlehead|Samphire|Cardoon|Oca|Mashua|Sunchoke/jerusalem artichoke|Scorzonera|Mizuna',
  }),
  bank('state', 'Name a U.S. state', {
    plankton: 'California|Texas|Florida|New York|Hawaii|Alaska',
    schooler: 'Washington|Ohio|Georgia|Michigan|Illinois|Arizona|Nevada|Colorado|Oregon|Pennsylvania|Massachusetts|New Jersey|Virginia|North Carolina|Tennessee|Louisiana',
    rare: 'Utah|Kentucky|Alabama|Mississippi|Minnesota|Wisconsin|Indiana|Missouri|Kansas|Oklahoma|South Carolina|Maryland|Connecticut|Iowa|Arkansas|New Mexico',
    deepcut: 'Montana|Idaho|Wyoming|Nebraska|Maine|Vermont|New Hampshire|West Virginia|North Dakota|South Dakota',
    krillion: 'Delaware|Rhode Island',
  }),
  bank('sport', 'Name a sport played with a ball', {
    plankton: 'Soccer/football|Basketball|Baseball|Tennis|Golf|Volleyball',
    schooler: 'American football|Rugby|Cricket|Hockey/field hockey|Bowling|Table tennis/ping pong|Softball|Handball|Water polo|Dodgeball|Badminton',
    rare: 'Lacrosse|Squash|Racquetball|Polo|Billiards/pool|Snooker|Kickball|Netball|Pickleball|Croquet',
    deepcut: 'Bocce|Hurling|Gaelic football|Jai alai|Sepak takraw|Futsal|Pétanque/petanque|Australian rules football/aussie rules|Korfball|Rounders|Wiffle ball|Cornhole',
    krillion: 'Kemari|Pelota|Tchoukball|Bossaball|Underwater rugby|Calcio storico|Buzkashi|Hornussen|Pesäpallo/pesapallo|Fistball',
  }),
  bank('element', 'Name a chemical element', {
    plankton: 'Oxygen|Hydrogen|Carbon|Gold|Iron|Helium',
    schooler: 'Nitrogen|Silver|Copper|Sodium|Calcium|Aluminum/aluminium|Lead|Uranium|Neon|Zinc|Mercury|Potassium|Chlorine|Sulfur/sulphur|Platinum|Lithium',
    rare: 'Magnesium|Silicon|Tin|Iodine|Fluorine|Phosphorus|Argon|Titanium|Nickel|Cobalt|Plutonium|Radium|Tungsten|Chromium|Boron|Arsenic',
    deepcut: 'Krypton|Xenon|Radon|Bromine|Barium|Manganese|Palladium|Selenium|Cesium/caesium|Beryllium|Bismuth|Gallium|Thorium|Polonium|Strontium|Vanadium|Iridium|Osmium',
    krillion: 'Yttrium|Hafnium|Rhenium|Praseodymium|Dysprosium|Thulium|Lutetium|Ruthenium|Tellurium|Promethium|Protactinium|Oganesson|Moscovium|Nihonium|Tennessine|Seaborgium|Rutherfordium',
  }),
  bank('color', 'Name a color', {
    plankton: 'Red|Blue|Green|Yellow|Purple|Orange|Pink|Black|White',
    schooler: 'Brown|Gray/grey|Silver|Gold|Teal|Turquoise|Violet|Indigo|Maroon|Navy|Beige|Magenta|Cyan|Lavender',
    rare: 'Crimson|Scarlet|Burgundy|Lime|Olive|Tan|Coral|Peach|Mint|Ivory|Charcoal|Aqua|Salmon|Mauve|Lilac|Amber',
    deepcut: 'Chartreuse|Vermilion|Ochre|Taupe|Periwinkle|Cerulean|Fuchsia|Mustard|Sepia|Puce|Ecru|Cobalt|Saffron|Umber|Sienna',
    krillion: 'Gamboge|Cattleya|Smaragdine|Glaucous|Coquelicot|Wenge|Falu red|Caput mortuum|Zaffre|Xanadu|Eburnean|Fulvous',
  }),
  bank('dino', 'Name a dinosaur', {
    plankton: 'Tyrannosaurus/t rex/trex/tyrannosaurus rex|Triceratops|Velociraptor/raptor|Stegosaurus',
    schooler: 'Brachiosaurus|Diplodocus|Spinosaurus|Ankylosaurus|Brontosaurus|Pterodactyl|Allosaurus|Parasaurolophus|Iguanodon',
    rare: 'Apatosaurus|Pachycephalosaurus|Dilophosaurus|Carnotaurus|Gallimimus|Compsognathus|Argentinosaurus|Giganotosaurus|Archaeopteryx|Oviraptor|Deinonychus',
    deepcut: 'Therizinosaurus|Baryonyx|Microraptor|Utahraptor|Maiasaura|Edmontosaurus|Corythosaurus|Protoceratops|Styracosaurus|Kentrosaurus|Troodon|Megalosaurus',
    krillion: 'Nigersaurus|Amargasaurus|Mamenchisaurus|Sinosauropteryx|Yi qi|Mei long|Irritator|Dracorex|Pentaceratops|Minmi',
  }),
  bank('cheese', 'Name a type of cheese', {
    plankton: 'Cheddar|Mozzarella|Parmesan|Swiss|Brie',
    schooler: 'Gouda|Feta|American|Blue cheese/blue|Provolone|Colby|Monterey Jack/jack|Cream cheese|Ricotta|Camembert|Pepper Jack',
    rare: 'Gruyère/gruyere|Emmental/emmentaler|Havarti|Manchego|Gorgonzola|Roquefort|Stilton|Halloumi|Mascarpone|Cottage cheese|Edam|Muenster/munster|Paneer|Goat cheese/chevre',
    deepcut: 'Pecorino|Asiago|Fontina|Comté/comte|Taleggio|Burrata|Raclette|Jarlsberg|Wensleydale|Limburger|Queso fresco|Reblochon|Gjetost/brunost',
    krillion: 'Casu marzu|Époisses/epoisses|Mimolette|Stinking Bishop|Vacherin|Tête de Moine/tete de moine|Caciocavallo|Leyden|Sbrinz',
  }),
];
