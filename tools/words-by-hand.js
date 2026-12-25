// The parts of the word list written by hand. build-words.mjs turns them into web/public/words.js.
export const THINGS = `
a person, a group of people, a cat, a dog, a puppy, a horse, a cow, a sheep, a goat, a pig, a donkey, a camel, a llama,
a deer, an elephant, a giraffe, a zebra, a lion, a tiger, a leopard, a cheetah, a lynx, a bear, a polar bear, a panda, a wolf, a fox,
a rabbit, a squirrel, a hamster, a mouse, a hedgehog, a raccoon, a skunk, a beaver, an otter, a bat, a kangaroo, a koala, a sloth,
a hippopotamus, a rhinoceros, a seal, a dolphin, a whale, a shark, a fish, a goldfish, a betta fish, a stingray, an octopus, a jellyfish,
a crab, a lobster, a shrimp, a snail, a starfish, a coral reef, a turtle, a frog, a lizard, an iguana, a chameleon, a snake, a crocodile, a dinosaur,
a bird, a parrot, an owl, an eagle, a duck, a goose, a swan, a chicken, a turkey, a peacock, a penguin, a flamingo, an ostrich, a pigeon,
a hummingbird, a butterfly, a bee, an ant, a beetle, a ladybug, a dragonfly, a grasshopper, a spider, a scorpion, a worm,
a flower, a rose, a sunflower, a daisy, a tree, a palm tree, a leaf, grass, a cactus, a mushroom, a potted plant,
an apple, a banana, an orange, a lemon, a strawberry, grapes, a pineapple, a watermelon, a coconut, a mango, a pomegranate, an avocado,
a tomato, a potato, a carrot, broccoli, cauliflower, corn, a cucumber, a pepper, an onion, a pumpkin, a cabbage,
bread, a sandwich, a hamburger, a hot dog, a pizza, pasta, rice, soup, a salad, sushi, a curry, meat, cheese, an egg, a pretzel, a bagel,
a cake, a cookie, a doughnut, ice cream, chocolate, a cup of coffee, a cup of tea, a glass of wine, a beer, a bottle of water, juice,
a car, a sports car, a truck, a bus, a van, a taxi, a motorcycle, a bicycle, a scooter, a train, an airplane, a helicopter, a rocket, a hot air balloon,
a boat, a sailing boat, a ship, a canoe, a tractor, an ambulance, a fire engine, a wheel, a traffic light, a road sign, a road, a bridge,
a house, a castle, a church, a mosque, a temple, a skyscraper, a tower, a lighthouse, a barn, a greenhouse, a stadium, a shop, a city, a village, a street,
a beach, a mountain, a volcano, a desert, a forest, a lake, a river, a waterfall, the sea, the sky, clouds, a sunset, snow, fire, the moon, a galaxy, a garden, a field,
a kitchen, a bedroom, a bathroom, a living room, an office, a classroom, a restaurant, a library, a swimming pool,
a chair, a sofa, a table, a bed, a lamp, a mirror, a clock, a wristwatch, a vase, a candle, a curtain, a door, a window, stairs, a bookshelf,
a cup, a bowl, a plate, a spoon, a fork, a knife, a teapot, a frying pan, a bottle, a refrigerator, an oven, a microwave, a toaster, a washing machine,
a laptop, a computer keyboard, a computer mouse, a mobile phone, a television, a camera, headphones, a loudspeaker, a remote control, a robot, a printer,
a book, a newspaper, a map, a page of text, a chart, a drawing, a painting, a sculpture, a pen, a pencil, scissors, a backpack, a suitcase, a handbag, a wallet, an umbrella, a key, a coin, money,
a shirt, a dress, a suit, a jacket, jeans, a hat, a helmet, a shoe, a boot, a sock, a glove, sunglasses, a necklace, a ring, a mask,
a guitar, a piano, a violin, a drum, a trumpet, a saxophone, a football, a basketball, a tennis ball, a golf ball, a tennis racket, a skateboard, a surfboard, skis,
a hammer, a screwdriver, a drill, a saw, a ladder, a rope, a bucket, a broom, a toy, a teddy bear, a doll, a balloon, a kite, a gift, a flag, a fountain, a statue, a tent
`.split(",").map((thing) => thing.trim());

// Broad words and what counts as one, so "an animal" is right for a photo of a cat.
const groups = {
  "big cat": "lion, tiger, leopard, cheetah, lynx",
  dog: "puppy",
  fish: "goldfish, betta fish, stingray, shark, clownfish",
  "sea creature": "fish, goldfish, betta fish, stingray, shark, seal, dolphin, whale, octopus, jellyfish, crab, lobster, shrimp, starfish, coral reef",
  bird: "parrot, owl, eagle, duck, goose, swan, chicken, turkey, peacock, penguin, flamingo, ostrich, pigeon, hummingbird",
  insect: "butterfly, bee, ant, beetle, ladybug, dragonfly, grasshopper",
  lizard: "iguana, chameleon",
  reptile: "lizard, iguana, chameleon, snake, crocodile, turtle, dinosaur",
  mammal: "cat, dog, puppy, horse, cow, sheep, goat, pig, donkey, camel, llama, deer, elephant, giraffe, zebra, lion, tiger, leopard, cheetah, lynx, bear, polar bear, panda, wolf, fox, rabbit, squirrel, hamster, mouse, hedgehog, raccoon, skunk, beaver, otter, bat, kangaroo, koala, sloth, hippopotamus, rhinoceros, seal, dolphin, whale",
  pet: "cat, dog, puppy, rabbit, hamster, mouse, goldfish, betta fish, parrot, turtle",
  person: "group of people", people: "person, group of people", human: "person, group of people",
  flower: "rose, sunflower, daisy", tree: "palm tree",
  plant: "flower, rose, sunflower, daisy, tree, palm tree, leaf, grass, cactus, potted plant",
  fruit: "apple, banana, orange, lemon, strawberry, grapes, pineapple, watermelon, coconut, mango, pomegranate, avocado, tomato",
  vegetable: "tomato, potato, carrot, broccoli, cauliflower, corn, cucumber, pepper, onion, pumpkin, cabbage",
  drink: "cup of coffee, cup of tea, glass of wine, beer, bottle of water, juice", coffee: "cup of coffee", tea: "cup of tea",
  dessert: "cake, cookie, doughnut, ice cream, chocolate",
  car: "sports car, taxi", truck: "fire engine", boat: "sailing boat, ship, canoe", ship: "boat, sailing boat",
  vehicle: "car, sports car, truck, bus, van, taxi, motorcycle, bicycle, scooter, train, airplane, helicopter, rocket, boat, sailing boat, ship, canoe, tractor, ambulance, fire engine",
  building: "house, castle, church, mosque, temple, skyscraper, tower, lighthouse, barn, greenhouse, stadium, shop",
  mountain: "volcano",
  landscape: "beach, mountain, volcano, desert, forest, lake, river, waterfall, sea, sky, clouds, sunset, snow, field, garden, road",
  room: "kitchen, bedroom, bathroom, living room, office, classroom, library, restaurant",
  bread: "bagel, pretzel, sandwich", seafood: "crab, lobster, shrimp, fish, octopus",
  furniture: "chair, sofa, table, bed, bookshelf, lamp", clock: "wristwatch", watch: "wristwatch",
  computer: "laptop, computer keyboard, computer mouse", keyboard: "computer keyboard", phone: "mobile phone", bag: "backpack, handbag, suitcase",
  electronics: "laptop, computer keyboard, computer mouse, mobile phone, television, camera, headphones, loudspeaker, remote control, printer",
  clothing: "shirt, dress, suit, jacket, jeans, hat, helmet, shoe, boot, sock, glove",
  "musical instrument": "guitar, piano, violin, drum, trumpet, saxophone", instrument: "guitar, piano, violin, drum, trumpet, saxophone",
  ball: "football, basketball, tennis ball, golf ball", tool: "hammer, screwdriver, drill, saw, ladder, scissors, knife",
};
groups.animal = [groups.mammal, groups.bird, groups.insect, groups.reptile, groups["sea creature"], "bird, frog, spider, scorpion, worm, snail"].join(", ");
groups.food = [groups.fruit, groups.vegetable, groups.dessert, "bread, sandwich, hamburger, hot dog, pizza, pasta, rice, soup, salad, sushi, curry, meat, cheese, egg, pretzel, bagel"].join(", ");
groups.nature = [groups.landscape, groups.plant].join(", ");
export const GROUPS = Object.fromEntries(Object.entries(groups).map(([name, list]) => [name, new Set(list.split(", "))]));

// Other names for things on the list.
export const SAME = {
  kitty: "cat", "house cat": "cat", hare: "rabbit", bunny: "rabbit", hen: "chicken", rooster: "chicken", alligator: "crocodile", tortoise: "turtle", ladybird: "ladybug",
  yacht: "sailing boat", sailboat: "sailing boat", plane: "airplane", aeroplane: "airplane", bike: "bicycle", motorbike: "motorcycle", "fire truck": "fire engine",
  tv: "television", cellphone: "mobile phone", smartphone: "mobile phone", couch: "sofa", burger: "hamburger", espresso: "cup of coffee", "soccer ball": "football",
  hippo: "hippopotamus", rhino: "rhinoceros", ocean: "sea", trainers: "shoe", sneaker: "shoe", fridge: "refrigerator", watch: "wristwatch", bull: "cow", ram: "sheep", hog: "pig", mug: "cup", donut: "doughnut",
};


// Common things missing from the lists above and from ImageNet and COCO.
export const EXTRA = `bull, calf, rat, monkey|, lamb, salmon, hawk, crow, raven, falcon, foal, kitten, moth, elk, sparrow, mole, hound, mammoth, caterpillar, bulldog,
coyote, sturgeon, tuna, trout, catfish, nightingale, bison, moose, reindeer, alpaca, antelope, guinea pig, ferret, chipmunk, badger, lemur|, anteater, walrus, sea turtle, seahorse, squid, clam, oyster, mussel,
eel, clownfish, piranha, woodpecker, robin, seagull, pelican, stork, vulture, kingfisher, swallow, turkey, cockatoo, toucan, puffin, kiwi, centipede, cockroach, mosquito, wasp, housefly, firefly, termite, praying mantis, cricket, tick, feather, nest, bird cage, paw print,
sugar, milk, butter, honey, sauce, candy, pie, jam, bacon, ham, pork, steak, berry, toast, champagne, cocktail, sausage, whiskey, spaghetti, seafood, blackberry, yogurt, pudding, pastry, pear, noodles, pickle, broth, porridge, pancake, muffin, cupcake, melon, waffle, burrito, taco, dumpling, sushi roll, kebab, omelette, fried egg, french fries, popcorn, crisps, nuts, peanut, almond, walnut, chestnut, garlic, ginger, chili pepper, eggplant, lettuce, spinach, celery, asparagus, peas, beans, zucchini, sweet potato, beetroot, radish, okra, yam, cassava, plantain, papaya, peach, plum, cherry, blueberry, raspberry, blackcurrant, lime, grapefruit, fig, date, guava, passion fruit, dragon fruit, lychee, coconut milk, cocoa pod, olive, wheat, barley, oats, flour, fried chicken, roast chicken, fish and chips, stew, chili, lasagne, mashed potato, tofu, jollof rice, wedding cake, birthday cake, lollipop, chocolate bar, croissant, baguette, cracker, milkshake, smoothie, lemonade,
lily, orchid, tulip, lotus, lavender, poppy, daffodil, hibiscus, dandelion, cherry blossom, ivy, fern, moss, bamboo, pine tree, oak tree, birch tree, willow tree, maple leaf, pine cone, acorn, log, tree stump, tree bark, seed, wheat field, rice field, vineyard, orchard, bonsai, seaweed, algae, bouquet, wreath,
rock, island, valley, canyon, cave, cliff, rainbow, planet, meteor, comet, glacier, iceberg, swamp, stream, pond, sand dune, coast, lagoon, hill, meadow, jungle, night sky, storm, lightning, tornado, fog, rain, wave, ice, sand, mud, puddle, smoke, fireworks, campfire,
hospital, hotel, airport, train station, factory, school, museum, prison, warehouse, garage, farm, farmhouse, cottage, apartment building, office building, cabin, hut, palace, fortress, ruins, cathedral, chapel, synagogue, monastery, shrine, pyramid, windmill, water tower, fire station, supermarket, bakery, cafe, bar, cinema, theater, gym, playground, amusement park, zoo, aquarium, market, shopping mall, parking lot, petrol station, car wash, construction site, crane, scaffolding, tunnel, railway track, highway, alley, sidewalk, pavement, stairs, escalator, elevator, corridor, balcony, porch, patio, roof, chimney, fence, gate, brick wall, courtyard, cemetery, harbour, pier, lighthouse, dam, canal, runway, skate park, golf course, tennis court, football pitch, basketball court, running track, boxing ring,
pickup truck, limousine, minibus, camper van, go-kart, rickshaw, tricycle, wheelchair, pram, horse cart, carriage, tram, subway train, cable car, fighter jet, glider, drone, satellite, space station, spacesuit, parachute, submarine, ferry, cruise ship, cargo ship, motorboat, kayak, raft, jet ski, anchor, engine, tyre, steering wheel, dashboard, car seat, number plate, headlight, bulldozer, excavator, forklift, cement mixer, combine harvester, plough,
shelf, wardrobe, drawer, desk, bench, stool, armchair, bunk bed, cot, crib, mattress, pillow, blanket, towel, carpet, rug, wallpaper, fireplace, radiator, fan, air conditioner, light bulb, lantern, chandelier, torch, candlestick, bathtub, shower, sink, tap, toilet, toilet paper, toothbrush, toothpaste, soap, shampoo, comb, hairbrush, hairdryer, razor, lipstick, makeup, perfume, nail polish, vacuum cleaner, mop, dustpan, dustbin, recycling bin, laundry basket, iron, ironing board, sewing machine, needle, thread, button, zip, yarn, knitting, quilt, fabric, lace,
mug, glass, jug, jar, tin can, saucepan, wok, kettle, blender, mixer, dishwasher, stove, barbecue grill, chopping board, rolling pin, whisk, ladle, spatula, tongs, colander, grater, peeler, corkscrew, bottle opener, chopsticks, straw, napkin, tray, lunch box, picnic basket, thermos, cooler,
desktop computer, computer monitor, tablet computer, touchscreen, circuit board, hard drive, USB stick, memory card, cable, plug, socket, battery, charger, router, projector, radio, record player, vinyl record, cassette tape, CD, microphone, video camera, tripod, telescope, microscope, binoculars, magnifying glass, game controller, joystick, virtual reality headset, calculator, typewriter, telephone, walkie-talkie, barcode, QR code, screenshot, graph, spreadsheet, diagram, blueprint, x-ray,
notebook, envelope, stamp, postcard, letter, magazine, comic, calendar, poster, sticker, label, receipt, ticket, passport, banknote, credit card, crayon, marker, paintbrush, paint, eraser, ruler, stapler, paper clip, tape, glue, folder, clipboard, whiteboard, blackboard, chalk, globe,
sweater, hoodie, t-shirt, coat, raincoat, vest, skirt, shorts, trousers, leggings, pyjamas, uniform, apron, tie, bow tie, scarf, shawl, headscarf, turban, cap, beanie, crown, tiara, earring, bracelet, brooch, belt, buckle, sandal, slipper, high heels, trainers, flip-flops, football boots, ice skates, roller skates, goggles, glasses, sari, kimono, kente cloth, wedding dress, costume,
cello, flute, clarinet, harp, harmonica, accordion, banjo, ukulele, bass guitar, electric guitar, drum kit, djembe, xylophone, tambourine, bagpipes, organ, sheet music, volleyball, rugby ball, cricket bat, cricket ball, baseball, baseball bat, baseball glove, hockey stick, hockey puck, badminton racket, shuttlecock, table tennis bat, golf club, bowling ball, bowling pin, frisbee, dartboard, archery target, boxing gloves, dumbbell, barbell, treadmill, exercise bike, yoga mat, jump rope, trampoline, swing, slide, seesaw, sandpit, medal, trophy, whistle, snowboard, sled, fishing rod, fishing net, life jacket, sleeping bag, hammock, compass,
nail, screw, bolt, nut, spanner, pliers, axe, shovel, rake, hoe, wheelbarrow, watering can, hose, lawnmower, chainsaw, tape measure, toolbox, paint roller, chain, padlock, key ring, hook, wire, pipe, plank, brick, tile, concrete, glass window, metal, wood, leather, paper, cardboard, plastic, foil, bubble wrap, stone wall, marble, crystal, gemstone, diamond, gold, silver, pearl, shell, fossil, skeleton, bone,
syringe, stethoscope, thermometer, bandage, pills, medicine bottle, crutch, hospital bed, test tube, first aid kit, face mask, hand sanitiser,
board game, chessboard, dice, playing cards, jigsaw puzzle, building blocks, toy car, toy train, puppet, rubber duck, spinning top, rocking horse, dollhouse, action figure, snowman, scarecrow, christmas tree, christmas decoration, lantern festival, easter egg, jack-o'-lantern, party hat, confetti, ribbon, paper plane, origami,
totem pole, monument, obelisk, bust, stained glass, mosaic, graffiti, mural, portrait, logo, pattern, texture, silhouette, shadow, reflection, sundial, hourglass, stopwatch, alarm clock, weather vane, signpost, stop sign, billboard, street lamp, mailbox, fire hydrant, parking meter, phone box, traffic cone, manhole cover, bin bag, shopping bag, shopping trolley, cardboard box, crate, pallet, barrel, basket, sack, parcel, vending machine, cash register, scales, safe, bell, incense, prayer beads`
  .split(",").map((n) => n.trim()).filter((n) => n && !n.endsWith("|"));

// Never suggested: weapons, underwear and swimwear, and things that could hurt in the wrong place.
export const OMIT = new Set(`assault rifle, rifle, revolver, guillotine, missile, projectile, cannon, holster, bikini, brassiere, maillot, tank suit, swimming trunks, swimming cap, diaper, nipple, bra, coffin, prison, band aid, bath towel, web site, menu, dugong, hog, wig, handgun, scabbard,
maillot tank suit, sports ball, cell phone, crane bird, groom, scuba diver, baseball player, ballplayer, person, group of people`.split(/,\s*/).filter((n) => !["person", "group of people"].includes(n)));

// Written without "a" or "an".
export const UNCOUNTED = new Set(`noodles, french fries, crisps, nuts, peas, beans, oats, flour, sugar, milk, butter, honey, jam, bacon, ham, pork, toast, champagne, whiskey, spaghetti, seafood, yogurt, pudding, broth, porridge, popcorn, garlic, ginger, lettuce, spinach, celery, asparagus, okra, cassava, coconut milk, wheat, barley, fried chicken, roast chicken, fish and chips, stew, chili, lasagne, mashed potato, tofu, jollof rice, lemonade, lavender, cherry blossom, ivy, moss, bamboo, tree bark, seaweed, algae, sauce, candy, pastry,
night sky, lightning, fog, rain, ice, sand, mud, smoke, fireworks, ruins, scaffolding, stairs, toilet paper, toothpaste, soap, shampoo, makeup, perfume, nail polish, thread, yarn, knitting, fabric, lace, tongs, chopsticks, binoculars, tape, glue, chalk, paint, shorts, trousers, leggings, pyjamas, high heels, trainers, flip-flops, football boots, ice skates, roller skates, goggles, glasses, kente cloth, bagpipes, sheet music, boxing gloves, pliers, wire, concrete, metal, wood, leather, paper, cardboard, plastic, foil, bubble wrap, marble, gold, silver, pills, dice, playing cards, building blocks, confetti, ribbon, origami, stained glass, graffiti, prayer beads, scales, incense, hand sanitiser,
corn, broccoli, sunglasses, sunglass, skis, scissors, chainlink fence, guacamole, hay, ice cream, red wine, espresso, velvet, wool, jeans, carbonara, chocolate sauce, plate rack, hair drier, potpie, mashed potato, rapeseed, hot pot, consomme, dough, eggnog, tennis racket|, cornfield`.split(/,\s*/));
