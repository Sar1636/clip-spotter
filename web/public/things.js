// Common things the app compares a photo with, so it can say "that looks more like a cat".
// Kept to everyday words. Apes are left out on purpose, and people are only ever "a person" or
// "a group of people", because models like CLIP can make offensive mistakes about people.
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
  fish: "goldfish, betta fish, stingray, shark",
  "sea creature": "fish, goldfish, betta fish, stingray, shark, seal, dolphin, whale, octopus, jellyfish, crab, lobster, shrimp, starfish, coral reef",
  bird: "parrot, owl, eagle, duck, goose, swan, chicken, turkey, peacock, penguin, flamingo, ostrich, pigeon, hummingbird",
  insect: "butterfly, bee, ant, beetle, ladybug, dragonfly, grasshopper",
  lizard: "iguana, chameleon",
  reptile: "lizard, iguana, chameleon, snake, crocodile, turtle, dinosaur",
  mammal: "cat, dog, puppy, horse, cow, sheep, goat, pig, donkey, camel, llama, deer, elephant, giraffe, zebra, lion, tiger, leopard, cheetah, lynx, bear, polar bear, panda, wolf, fox, rabbit, squirrel, hamster, mouse, hedgehog, raccoon, skunk, beaver, otter, bat, kangaroo, koala, sloth, hippopotamus, rhinoceros, seal, dolphin, whale",
  pet: "cat, dog, puppy, rabbit, hamster, mouse, fish, goldfish, betta fish, bird, parrot, turtle, lizard",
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
  kitten: "cat", kitty: "cat", "house cat": "cat", hare: "rabbit", bunny: "rabbit", hen: "chicken", rooster: "chicken", alligator: "crocodile", tortoise: "turtle", ladybird: "ladybug",
  yacht: "sailing boat", sailboat: "sailing boat", plane: "airplane", aeroplane: "airplane", bike: "bicycle", motorbike: "motorcycle", "fire truck": "fire engine",
  tv: "television", cellphone: "mobile phone", smartphone: "mobile phone", couch: "sofa", burger: "hamburger", espresso: "cup of coffee", "soccer ball": "football",
  hippo: "hippopotamus", rhino: "rhinoceros", ocean: "sea", trainers: "shoe", sneaker: "shoe", fridge: "refrigerator", watch: "wristwatch", bull: "cow", ram: "sheep", hog: "pig", mug: "cup", donut: "doughnut",
};

// Ways of asking whether a photo shows people. CLIP often notices the clothes but not the person.
export const PERSON = ["a person", "a group of people", "a man", "a woman", "a child", "a person wearing clothes",
  "the face of a person", "a man wearing a costume", "a woman wearing a dress", "people at an event"];
