/**
 * Prompt enrichment & subject classification for stylized studio generation.
 * Preserves authentic claymation styling while classifying subjects into browseable warehouse categories.
 */

const ANIMAL_DICT = {
    dog: 'a cute friendly dog sculpted from brown and white plasticine clay, four clay paws, floppy clay ears, small black clay nose, rolled clay tail, clay animal puppet',
    cat: 'a cute cat sculpted from orange plasticine clay, four clay paws with clay pads, pointed clay ears, rolled clay tail, clay whiskers, clay animal puppet',
    puppy: 'a tiny puppy made of soft colored clay dough, four short clay legs with paws, wagging clay tail, cute clay snout, plasticine pet',
    kitten: 'a tiny kitten made of soft colored plasticine clay, four tiny clay paws, pointed clay ears, cute clay whiskers',
    frog: 'a bright green tree frog made of smooth green plasticine clay, four bent clay legs with round suction toes, two round bulging clay eyes with black pupils, crouching clay frog',
    turtle: 'a cute sea turtle sculpted from green and brown plasticine clay, round patterned clay shell, four paddle-shaped clay flippers, small clay head',
    'sea turtle': 'a cute sea turtle sculpted from green and brown plasticine clay, round patterned clay shell, four paddle-shaped clay flippers, small clay head',
    panda: 'a cute chubby giant panda bear made of black and white plasticine clay, four round black clay paws, round black clay ears, black clay eye patches, seated clay bear',
    bear: 'a cute brown teddy bear sculpted from textured brown plasticine clay, four round clay paws, rounded clay ears, clay snout',
    duck: 'a bright yellow rubber-duck style bird made of yellow plasticine clay, flat orange clay beak, two orange clay webbed feet, small clay wings',
    penguin: 'a cute penguin sculpted from black, white and orange plasticine clay, two small black clay flipper wings, short orange clay beak, two orange clay feet',
    rabbit: 'a cute bunny rabbit made of white plasticine clay, two long upright clay ears, tiny pink clay nose with whiskers, four round clay paws, round cotton-like clay tail',
    lion: 'a cute cartoon lion made of golden yellow plasticine clay, round rolled orange clay mane, four clay paws, clay tail with tuft',
    tiger: 'a cute tiger sculpted from orange plasticine clay with black clay stripes pressed onto body, four clay paws, clay tail',
    elephant: 'a cute grey elephant sculpted from thick grey plasticine clay, long curving clay trunk, two large flat clay ears, four stump clay legs',
    pig: 'a cute little pink pig sculpted from pink plasticine clay, round flat clay snout with two nostrils, two floppy clay ears, curly clay tail, four short clay trotters',
    cow: 'a spotted dairy cow made of white and black plasticine clay patches, four clay legs with hooves, pink clay snout, small clay horns',
    dolphin: 'a friendly dolphin sculpted from smooth blue and grey plasticine clay, curved clay dorsal fin, two side flippers, clay tail fin',
    whale: 'a large cute blue whale made of dark blue plasticine clay, white underbelly clay strips, rounded clay tail fluke',
    owl: 'a cute round owl sculpted from brown plasticine clay, two large round layered clay eyes, tiny orange clay beak, two clay talons perched on a clay branch',
};

const FRUIT_DICT = {
    kiwi: 'a fresh green kiwi fruit sculpted from plasticine clay, cut in half displaying bright green clay flesh and concentric ring of tiny black clay seeds, fuzzy brown clay outer skin peel, completely inanimate clay food produce, NOT a bird, NOT an animal',
    'kiwi fruit': 'a fresh green kiwi fruit sculpted from plasticine clay, cut in half displaying bright green clay flesh and concentric ring of tiny black clay seeds, fuzzy brown clay outer skin peel, completely inanimate clay food produce, NOT a bird, NOT an animal',
    fig: 'a fresh purple fig fruit sculpted from plasticine clay, cut in half displaying rich red textured clay pulp and tiny yellow clay seeds, green clay stem, delicious clay fruit produce, NOT a human figure, NOT an action figure, NOT a character',
    'fig fruit': 'a fresh purple fig fruit sculpted from plasticine clay, cut in half displaying rich red textured clay pulp and tiny yellow clay seeds, green clay stem, delicious clay fruit produce, NOT a human figure, NOT an action figure, NOT a character',
    mango: 'a ripe yellow tropical mango fruit sculpted from glossy yellow and orange plasticine clay, smooth curved clay shape with a small green clay leaf, fresh clay fruit',
    apple: 'a shiny red apple fruit sculpted from bright red plasticine clay, brown clay stem, single green clay leaf, classic clay fruit',
    banana: 'a bright yellow banana made of curved yellow plasticine clay, green clay tip, resting flat on surface',
    orange: 'a round orange citrus fruit sculpted from textured orange plasticine clay, one half sliced open showing translucent clay wedges',
    strawberry: 'a heart-shaped red strawberry made of red plasticine clay, pressed with tiny seed indentations, crowned with green clay sepals',
    watermelon: 'a slice of watermelon sculpted from green rind clay and bright red flesh clay, pressed with tiny black clay seeds, clay food model',
    pineapple: 'a tropical pineapple sculpted from yellow diamond-patterned clay segments, topped with spiky green clay leaves, clay fruit',
    lemon: 'a bright yellow oval lemon made of textured yellow plasticine clay, small green clay leaf stem',
    donut: 'a round doughnut ring sculpted from tan dough clay, topped with thick melted chocolate clay frosting and colorful sprinkle clay bits',
    cake: 'a tiered miniature birthday cake sculpted from layered pastel plasticine clay, piped clay frosting swirls, tiny clay candles on top',
    pizza: 'a triangular slice of pizza made of tan baked crust clay, melted yellow cheese clay, round red pepperoni clay slices',
};

const OBJECT_DICT = {
    guitar: 'an acoustic classical guitar handcrafted from brown wooden-textured plasticine clay, hollow guitar body, clay soundhole, straight brown clay neck with stretched silver clay strings, standing upright on a clay stand, completely unplayed, NO musician, NO human',
    comb: 'a fine-toothed grooming hair comb sculpted from amber tortoiseshell plasticine clay, a single flat comb with straight clay teeth and smooth handle, resting flat on surface, clean inanimate object, NO hair, NO hands',
    mirror: 'an ornate handheld vanity mirror sculpted from golden plasticine clay, decorative carved clay frame and handle, smooth silver clay reflective mirror surface, resting flat on table, NO face reflected, NO hands',
    teapot: 'a traditional rounded ceramic teapot handcrafted from smooth porcelain-style clay, curved clay pouring spout, arched clay handle, fitted clay lid with a round knob, resting on tabletop, perfectly inanimate, NO eyes, NO hands',
    'ceramic teapot': 'a traditional rounded ceramic teapot handcrafted from smooth porcelain-style clay, curved clay pouring spout, arched clay handle, fitted clay lid with a round knob, resting on tabletop, perfectly inanimate, NO eyes, NO hands',
    'vintage car': 'a cute 1950s antique roadster car sculpted entirely from colored plasticine clay, rounded clay fenders, chrome-painted clay grille and headlights, four round black and white clay wheels, parked stationary, NO driver, NO eyes on car',
    'magic wand': 'a mystical wizard wand sculpted from polished dark brown plasticine clay, slender shaft with a spiraled carved clay tip, resting flat on surface, NO hands holding it',
    camera: 'a vintage 35mm camera sculpted from black and silver plasticine clay, textured body, round clay lens, small clay dials on top, stationary object',
    clock: 'a twin-bell alarm clock sculpted from bright colored plasticine clay, round clock face with clay numbers and hands, two round clay bells on top with a tiny hammer, two clay peg feet',
    'wooden chair': 'a sturdy four-legged miniature chair sculpted from brown wood-textured plasticine clay, straight backrest slats, stable handmade clay furniture',
    backpack: 'a travel backpack sculpted from blue canvas-textured plasticine clay, small clay zipper pockets, two rolled clay shoulder straps, standing upright alone',
};

const CATEGORY_KEYWORDS = {
    animals: [
        'dog', 'cat', 'puppy', 'kitten', 'bear', 'panda', 'frog', 'duck', 'turtle', 'tortoise',
        'bird', 'fish', 'elephant', 'lion', 'tiger', 'rabbit', 'bunny', 'monkey', 'deer', 'wolf',
        'fox', 'horse', 'cow', 'pig', 'sheep', 'goat', 'chicken', 'rooster', 'hen', 'owl',
        'parrot', 'penguin', 'whale', 'dolphin', 'shark', 'octopus', 'crab', 'bee', 'butterfly',
        'spider', 'snake', 'lizard', 'dinosaur', 'dragon', 'mouse', 'rat', 'hamster', 'hedgehog',
        'otter', 'seal', 'walrus', 'koala', 'kangaroo', 'giraffe', 'zebra', 'hippo', 'rhino',
        'flamingo', 'eagle', 'swan', 'peacock', 'squirrel', 'raccoon', 'camel', 'llama', 'starfish',
    ],
    food: [
        'fruit', 'apple', 'banana', 'orange', 'mango', 'kiwi', 'fig', 'lemon', 'lime', 'grape',
        'strawberry', 'berry', 'watermelon', 'melon', 'pineapple', 'peach', 'plum', 'cherry',
        'avocado', 'coconut', 'papaya', 'cake', 'donut', 'cookie', 'bread', 'pizza', 'burger',
        'sushi', 'coffee', 'cheese', 'croissant', 'cupcake', 'ice', 'ramen', 'taco', 'pie', 'tea',
    ],
    nature: [
        'rose', 'tree', 'cactus', 'mushroom', 'leaf', 'sunflower', 'bamboo', 'lotus', 'tulip',
        'blossom', 'fern', 'dandelion', 'daisy', 'flower', 'mountain', 'waterfall', 'island',
        'rainbow', 'cloud', 'forest', 'crystal', 'coral', 'bonsai',
    ],
    vehicles: [
        'car', 'bicycle', 'bus', 'airplane', 'plane', 'sailboat', 'train', 'helicopter',
        'submarine', 'motorcycle', 'truck', 'balloon', 'canoe', 'scooter', 'yacht', 'tractor',
        'skateboard', 'blimp', 'spaceship', 'rocket', 'ship', 'boat',
    ],
    science: [
        'planet', 'saturn', 'mars', 'earth', 'moon', 'sun', 'star', 'comet', 'galaxy',
        'solar', 'meteor', 'atom', 'volcano', 'telescope', 'microscope', 'magnet', 'brain',
        'heart', 'skeleton', 'dna', 'flask', 'compass',
    ],
    architecture: [
        'pyramid', 'lighthouse', 'castle', 'bridge', 'windmill', 'colosseum', 'pagoda',
        'tower', 'igloo', 'monument', 'cottage', 'cabin', 'barn', 'palace', 'fountain', 'house',
    ],
    instruments: [
        'guitar', 'violin', 'drum', 'piano', 'flute', 'trumpet', 'saxophone', 'harp', 'cello',
    ],
    objects: [
        'hat', 'chair', 'hammer', 'umbrella', 'key', 'lamp', 'clock', 'camera', 'book',
        'scissors', 'backpack', 'flashlight', 'telephone', 'cup', 'mirror', 'comb', 'teapot',
        'wand', 'watch', 'crown', 'sword', 'shield', 'chest', 'bell', 'candle', 'lantern',
        'vase', 'trophy', 'headphones', 'radio', 'laptop', 'globe', 'pen', 'gift', 'ball', 'racket',
    ],
};

const CLAY_CORE_POSITIVE =
    '((claymation stop-motion style)):1.5, ((sculpted entirely from colored plasticine modeling clay)):1.4, handcrafted plasticine dough sculpture, visible subtle fingerprint impressions and clay tool marks, soft matte clay finish, adorable stop-motion puppet aesthetic, simple clean clay shapes, clean plain light grey tabletop studio background, soft studio lighting, sharp focus';

const CLAY_CORE_NEGATIVE =
    '(photorealistic:1.4), (realistic photo:1.4), (3D CGI render:1.3), Blender render, digital 3D, glossy shiny plastic, porcelain glaze, ceramic gloss, metallic reflections, smooth digital art, vector, drawing, painting, illustration, sketch, blurry, low quality, deformed, watermark, text';

export function classifySubject(subject) {
    const norm = (subject || '').toLowerCase().trim();
    if (!norm) return 'general';
    const words = norm.split(/[\s_-]+/).filter(Boolean);

    for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
        if (words.some((w) => keywords.includes(w) || keywords.some((k) => k.length >= 4 && w.endsWith(k)))) {
            return category;
        }
    }
    return 'objects';
}

export function enrichPrompt(subject, extraNegative = '') {
    const norm = (subject || '').toLowerCase().trim();
    const cleanKey = norm.replace(
        /^(red|blue|green|yellow|orange|purple|pink|white|black|golden|wooden|vintage|fresh|cute|sweet|miniature)\s+/,
        ''
    );
    const detectedCategory = classifySubject(norm);
    const appendNeg = (base) => (extraNegative ? `${base}, ${extraNegative}` : base);

    if (FRUIT_DICT[cleanKey] || FRUIT_DICT[norm]) {
        const desc = FRUIT_DICT[cleanKey] || FRUIT_DICT[norm];
        const neg = appendNeg(
            `human, person, man, woman, child, character, doll, animal, bird, wings, beak, eyes, mouth, face, hands, limbs, legs, clothes, ${CLAY_CORE_NEGATIVE}`
        );
        return {
            category: 'food',
            prompt: `(${desc}:1.5), ${CLAY_CORE_POSITIVE}`,
            negativePrompt: neg,
            negative: neg,
        };
    }

    if (OBJECT_DICT[cleanKey] || OBJECT_DICT[norm]) {
        const desc = OBJECT_DICT[cleanKey] || OBJECT_DICT[norm];
        const neg = appendNeg(
            `human, person, man, woman, child, player, driver, wearer, hands, fingers, arms, legs, feet, head, face, eyes, mouth, nose, alive, character, clothes, ${CLAY_CORE_NEGATIVE}`
        );
        return {
            category: detectedCategory,
            prompt: `(${desc}:1.5), ${CLAY_CORE_POSITIVE}`,
            negativePrompt: neg,
            negative: neg,
        };
    }

    if (ANIMAL_DICT[cleanKey] || ANIMAL_DICT[norm]) {
        const desc = ANIMAL_DICT[cleanKey] || ANIMAL_DICT[norm];
        const neg = appendNeg(
            `human, person, man, woman, child, boy, girl, anthropomorphic, clothes, shirt, pants, shoes, human hands, human arms, human legs, bipedal humanoid, pet owner, holding, extra limbs, bad anatomy, ${CLAY_CORE_NEGATIVE}`
        );
        return {
            category: 'animals',
            prompt: `(${desc}:1.5), standing animal pose with four clay paws, ${CLAY_CORE_POSITIVE}`,
            negativePrompt: neg,
            negative: neg,
        };
    }

    if (detectedCategory === 'animals') {
        const neg = appendNeg(
            `human, person, man, woman, child, anthropomorphic, clothes, shirt, pants, shoes, human hands, human arms, human legs, humanoid body, holding, extra limbs, bad anatomy, ${CLAY_CORE_NEGATIVE}`
        );
        return {
            category: 'animals',
            prompt: `(a cute ${norm} animal sculpted from colored plasticine clay, four clay paws and legs, small clay animal ears and tail, handcrafted clay creature:1.5), ${CLAY_CORE_POSITIVE}`,
            negativePrompt: neg,
            negative: neg,
        };
    }

    if (detectedCategory === 'food') {
        const neg = appendNeg(
            `human, person, animal, bird, eyes, mouth, face, hands, limbs, feet, living creature, clothes, ${CLAY_CORE_NEGATIVE}`
        );
        return {
            category: 'food',
            prompt: `(fresh ${norm} sculpted from colorful plasticine modeling clay, realistic clay food produce, simple clean edible food shape:1.5), ${CLAY_CORE_POSITIVE}`,
            negativePrompt: neg,
            negative: neg,
        };
    }

    const neg = appendNeg(
        `human, person, man, woman, child, player, driver, hands, fingers, arms, legs, eyes, face, mouth, alive, character, clothes, ${CLAY_CORE_NEGATIVE}`
    );
    return {
        category: detectedCategory,
        prompt: `(a miniature ${norm} handcrafted entirely from colored plasticine clay, standalone inanimate clay model resting on flat surface:1.5), ${CLAY_CORE_POSITIVE}`,
        negativePrompt: neg,
        negative: neg,
    };
}
