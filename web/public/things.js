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
