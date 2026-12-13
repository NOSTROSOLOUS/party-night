// Going, Going, Gone!: everyone invents and draws cursed products from a listing prompt, then they're auctioned
// off live on the TV (anonymously). Everyone starts with $1,000 and bids from their phone; the money goes to
// the item's maker. Bids in the last seconds extend the clock. At the end the room appraises the haul: everyone
// votes for their favorite item, and each vote adds value to whoever owns it. Richest player wins.
const { shuffle, timing, clean, picker, ranked } = require('./util');

const LISTINGS = ['A cursed household appliance', 'The worst possible wedding gift', 'Something from a haunted garage sale',
  'A product banned in 12 countries', 'A kitchen gadget nobody asked for', 'Merch from the world\'s worst theme park',
  'A self-help device for terrible people', 'A pet that should not be legal to sell', 'Gym equipment for extremely lazy people',
  'A toy that got recalled after one day', 'A luxury item for raccoons', 'Something that should never be app-controlled',
  'A vehicle for the end of the world', 'A suspicious antique with a dark past', 'Something your ex left behind',
  'A breakfast cereal for villains', 'A dating accessory that makes everything worse', 'A smart home device that judges you',
  'A fashion accessory for committing crimes', 'An invention to avoid talking to people', 'The final boss of office supplies',
  'A souvenir from a vacation gone horribly wrong', 'Something to liven up a funeral', 'A survival tool for family dinners',
  'An infomercial product that causes more problems than it solves', 'A perfume with an unforgivable smell',
  'Furniture designed by a cat', 'A board game that ends friendships', 'A baby product designed by a sleep-deprived parent',
  'A weapon against Mondays', 'A tool for winning every argument', 'A diet product with alarming side effects',
  'A trophy for the worst achievement', 'Something sold only at gas stations at 3 a.m.', 'An heirloom nobody wants to inherit',
  'A hangover cure that is somehow worse than the hangover', 'A gadget for spying on your roommate', 'A bed for people with no shame',
  'A birthday present for someone you secretly hate', 'A medieval invention that is back in style', 'A mascot for a failing company',
  'Something you\'d find in a billionaire\'s panic room', 'A "healthy" snack that is clearly a scam', 'A ride at the sketchiest carnival',
  'A Halloween costume that gets you uninvited', 'A useless thing every influencer is selling right now',
  // ---- unhinged ----
  'A sex toy for a very specific kind of loser', 'Something the cops found in grandpa\'s shed', 'A haunted object that only haunts you a little',
  'Holy water, but cursed', 'A prosthetic for an organ nobody has', 'Taxidermy that is still slightly alive',
  'Something Satan regifted', 'A cologne that smells like your dad\'s divorce', 'An item from a cult\'s gift shop',
  'A toy for children that is legally a weapon', 'The last thing a wizard sold before going to prison', 'A lube with a terrible flavor',
  'Something you\'d find in a Florida man\'s glovebox', 'A mattress that knows things', 'A friendship bracelet made of human hair',
  'A body pillow of someone you shouldn\'t have a body pillow of', 'Something that fell off a UFO', 'A cursed doll with a LinkedIn profile',
  'An emotional support animal that makes everything worse', 'Something legally distinct from a bomb', 'An urn for a guy who isn\'t dead yet',
  'Underwear for a ghost', 'A dildo, but for a medieval knight', 'A hangover cure from a back-alley witch', 'Ancient Egyptian gas station snacks',
  'A wedding dress for your second divorce', 'Something sold exclusively in the dark web\'s gift shop', 'A diaper for an adult with ambition',
  // ---- not just products: places, services, food, pets, tech, experiences ----
  'A vacation home with one terrible secret', 'A studio apartment listed as "cozy"', 'A food truck that only serves regret',
  'A theme restaurant that got shut down', 'A new flavor of potato chip that went too far', 'A cocktail invented during a breakup',
  'A vending machine you find in hell', 'An app that should be illegal', 'A smartwatch feature nobody wanted',
  'A subscription box for chaos', 'A dating app for a very specific audience', 'A startup that will definitely fail',
  'A crypto coin with a stupid mascot', 'A robot butler with an attitude', 'An AI assistant that has given up',
  'A video game console from a parallel universe', 'A self-driving car with trust issues', 'A drone that delivers bad news',
  'A pet rock with a personality disorder', 'A hybrid animal a mad scientist is selling', 'A dog breed nobody should own',
  'A fish tank centerpiece for a supervillain', 'A spa treatment that is basically torture', 'A luxury cruise excursion gone wrong',
  'A team-building exercise HR banned', 'A summer camp for adults who need help', 'A cooking class for people who burn water',
  'A haunted hotel\'s room service menu item', 'A children\'s book that got pulled from shelves', 'A self-help book for raccoons',
  'A religion\'s starter pack', 'A national holiday nobody celebrates', 'A sport that should never be televised',
  'Olympic equipment for a new, worse sport', 'A wrestling championship belt for something embarrassing', 'A trophy from a small-town contest',
  'A school supply that would get you suspended', 'A science fair project that ended in evacuation', 'A museum exhibit that got a lot of complaints',
  'A celebrity\'s weirdest personal item', 'Something a rock star left in a hotel room', 'A prop from a horror movie that was "too real"',
  'Lost luggage from a very strange trip', 'Something washed up on the beach this morning', 'A fossil that scientists refuse to talk about',
  'A treasure chest with disappointing treasure', 'A wizard\'s worst potion', 'A knight\'s armor upgrade for cowards',
  'A spaceship interior designed by IKEA', 'An alien\'s souvenir from Earth', 'Space food that went horribly wrong',
  'A time machine with one tiny flaw', 'A post-apocalyptic luxury item', 'A zombie survival kit for idiots',
  'A Christmas gift for your worst coworker', 'A Valentine\'s Day gift that ends the relationship', 'An Easter basket from a cult',
  'A baby shower gift that ruins the party', 'A retirement gift that says "finally leave"', 'A housewarming gift that burns the house down',
  'A hair product with consequences', 'A tattoo you\'d regret by morning', 'A makeup product for looking more tired',
  'Shoes designed for a very specific crime', 'A hat that makes you instantly unemployable', 'A suit for your court appearance (you will lose)',
  'A mascot costume with a dark history', 'A garden gnome that watches you', 'Lawn decor that gets the HOA involved',
  'A candle scent called "Mistakes"', 'A plant that needs a disturbing amount of care', 'A rug that has seen things',
  'A family heirloom from your weird uncle', 'Something found in the walls of an old house', 'A time capsule from your worst year',
  'The world\'s most uncomfortable chair', 'A toilet with too many features', 'A bathtub accessory for maximum drama',
  'A sleep aid that gives you nightmares on purpose', 'A pillow that tells you the truth', 'An alarm clock that hates you',
  'An exercise machine for your face', 'A protein shake made of something unspeakable', 'A "detox" product that is just dirt',
  'Fan merch for the worst band ever', 'A concert ticket for an event that should be cancelled', 'An instrument that only plays wrong notes',
  'A wine for drinking alone at 2 p.m.', 'A beer brewed by someone in a crisis', 'An energy drink with a body count',
  'Something you\'d buy from a guy in a trench coat', 'A black market organ (it\'s weird)', 'Contraband from a prison talent show',
  'A senator\'s secret hobby kit', 'A tool for faking your own death', 'A disguise kit that fools nobody',
  'A participation trophy for adults', 'A plaque for the world\'s worst boss', 'A gift card to a store that should not exist'];

// Mix-and-match listings on top of the hand-written ones, so prompts rarely repeat even across many games.
const THINGS = ['fanny pack', 'toaster', 'bean bag chair', 'hot tub', 'wheelchair ramp', 'bidet', 'lava lamp', 'scooter', 'umbrella',
  'cereal', 'mattress', 'robot vacuum', 'body spray', 'hoverboard', 'lunchbox', 'onesie', 'snow globe', 'slow cooker', 'wig', 'treadmill',
  'cologne', 'trampoline', 'action figure', 'fidget spinner', 'nightlight', 'doorbell camera', 'yoga mat', 'piñata', 'tiara', 'kazoo',
  'coffin', 'karaoke machine', 'massage chair', 'baby monitor', 'phone case', 'tote bag', 'water bed', 'garden hose', 'muzzle', 'cape'];
const FOR = ['retired assassins', 'goths on a budget', 'divorced dads', 'raccoons with ambition', 'people who peaked in high school',
  'haunted Victorian children', 'tech bros', 'vampires on vacation', 'conspiracy theorists', 'people in witness protection',
  'pirates in recovery', 'emotionally unstable wizards', 'people who reply-all', 'clowns going through a breakup', 'cult leaders',
  'mall Santas', 'competitive eaters', 'sleep-deprived interns', 'swamp creatures', 'gym bros', 'grandmas who gamble',
  'ghosts who can\'t move on', 'reality TV villains', 'people banned from Applebee\'s', 'aliens pretending to be human',
  'middle managers', 'feral teenagers', 'disgraced magicians', 'people who live in a van', 'your nemesis'];
const TWISTS = ['that screams when you touch it', 'that is slightly haunted', 'with a subscription fee', 'that remembers everything you said',
  'that only works during a full moon', 'that smells like a crime scene', 'that judges you out loud', 'with a mysterious stain',
  'that is legally a firearm', 'that was recalled twice', 'made entirely of hot dogs', 'that cries at night', 'with Bluetooth for some reason',
  'that comes with a live ferret', 'that is also a tax shelter', 'that you can never return', 'that unlocks a curse', 'that is 90% glitter'];
const pick = a => a[Math.floor(Math.random() * a.length)];
const an = w => (/^[aeiou]/i.test(w) ? 'An ' : 'A ') + w;
const mixListing = () => (Math.random() < 0.5 ? `${an(pick(THINGS))} for ${pick(FOR)}` : `${an(pick(THINGS))} ${pick(TWISTS)}`);
const nextHand = picker(LISTINGS);
const nextListing = () => (Math.random() < 0.35 ? mixListing() : nextHand());

module.exports = {
  id: 'auction', name: 'Going, Going, Gone!', emoji: '🔨',
  tagline: 'Invent cursed products, then bid on each other\'s junk in a live auction',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const n = ctx.pids.length;
    const per = n <= 4 ? 3 : n <= 8 ? 2 : 1; // items per player, so there are enough lots
    const S = { intro: 16, create: 90 * per + 20, lot: 16, extend: 7, sold: 5, appraise: 35, reveal: 16, start: 1000,
      steps: [10, 50, 100], perVote: 200, priceless: 400 };
    const g = { items: [], lots: [], lot: -1, cash: new Map(ctx.pids.map(p => [p, S.start])), votes: new Map(),
      top: null, history: [], appraisals: [], prompts: new Map() };
    let counter = 0;
    for (const p of ctx.pids) g.prompts.set(p, Array.from({ length: per }, nextListing));
    const mine = pid => g.items.filter(i => i.maker === pid);

    // ---- making items ----
    function startAuction() {
      // anyone who ran out of time still gets their unfinished (but drawn or named) items in
      g.lots = shuffle(g.items.slice());
      if (!g.lots.length) return ctx.gameOver(g, 15);
      g.lot = -1;
      nextLot();
    }
    function nextLot() {
      g.lot++;
      g.top = null; g.history = [];
      if (g.lot >= g.lots.length) return ctx.phase(g, 'appraise', S.appraise, appraise);
      ctx.phase(g, 'lot', S.lot, sold);
    }
    function sold() {
      const item = g.lots[g.lot];
      if (g.top) {
        item.owner = g.top.pid; item.price = g.top.amount;
        g.cash.set(g.top.pid, g.cash.get(g.top.pid) - g.top.amount);
        g.cash.set(item.maker, g.cash.get(item.maker) + g.top.amount);
        // Evil: the auction house is crooked. The runner-up bidder pays their last bid too… and gets nothing.
        if (ctx.evil) {
          const runner = g.history.slice().reverse().find(b => b.pid !== g.top.pid);
          if (runner) {
            const paid = Math.min(runner.amount, g.cash.get(runner.pid));
            g.cash.set(runner.pid, g.cash.get(runner.pid) - paid);
            g.cash.set(item.maker, g.cash.get(item.maker) + paid);
            item.stung = { ...ctx.who(runner.pid), paid };
          }
        }
      } else { item.owner = item.maker; item.price = 0; }
      ctx.phase(g, 'sold', S.sold, nextLot);
    }

    // ---- appraisal: one vote each for the best item you didn't make ----
    function appraise() {
      const count = id => [...g.votes.values()].filter(v => v === id).length;
      const top = Math.max(0, ...g.items.map(i => count(i.id)));
      g.appraisals = g.items.map(i => {
        const votes = count(i.id), priceless = top > 0 && votes === top;
        const value = votes * S.perVote + (priceless ? S.priceless : 0);
        g.cash.set(i.owner, g.cash.get(i.owner) + value);
        return { id: i.id, votes, value, priceless };
      }).sort((a, b) => b.value - a.value || b.votes - a.votes);
      ctx.phase(g, 'reveal', S.reveal, () => ctx.gameOver(g, 40));
    }

    let soon = null;
    const soonBroadcast = () => { if (!soon) soon = ctx.after(0.15, () => { soon = null; ctx.broadcast(); }); };

    const itemView = i => i && { id: i.id, name: i.name, pitch: i.pitch, listing: i.listing, img: i.img ? '/img/' + i.img : null };
    const money = m => '$' + m.toLocaleString('en-US');
    const common = () => {
      const item = g.lots[g.lot];
      return {
        ...timing(g), per, steps: S.steps, start: S.start,
        lot: ['lot', 'sold'].includes(g.phase) ? {
          no: g.lot + 1, of: g.lots.length, ...itemView(item),
          bid: g.top ? { amount: g.top.amount, by: ctx.who(g.top.pid) } : null, bids: g.history.length,
          soldTo: g.phase === 'sold' && g.top ? ctx.who(g.top.pid) : null,
          stung: g.phase === 'sold' ? item.stung || null : null,
        } : null,
        items: ['appraise', 'reveal'].includes(g.phase) ? g.items.map(i => ({ ...itemView(i), price: i.price, owner: ctx.who(i.owner), unsold: !i.price })) : [],
        appraisals: g.phase === 'reveal' ? g.appraisals.map(a => {
          const i = g.items.find(x => x.id === a.id);
          return { ...a, ...itemView(i), price: i.price, owner: ctx.who(i.owner), maker: ctx.who(i.maker), unsold: !i.price };
        }) : [],
        scoreboard: ['reveal', 'over'].includes(g.phase) || g.phase === 'lot' || g.phase === 'sold'
          ? ranked(ctx, g.cash).map(s => ({ ...s, score: money(s.score) })) : [],
        votesCast: g.votes.size, votesNeeded: n,
      };
    };

    return {
      start: () => ctx.phase(g, 'intro', S.intro, () => ctx.phase(g, 'create', S.create, startAuction, 3)),
      hostView: () => ({
        ...common(),
        players: ctx.pids.map(pid => ({ ...ctx.who(pid), made: mine(pid).length, cash: g.cash.get(pid), voted: g.votes.has(pid) })),
      }),
      playerView(pid) {
        const item = g.lots[g.lot];
        const made = mine(pid).length;
        return {
          ...common(),
          cash: g.cash.get(pid),
          made,
          listing: g.phase === 'create' && made < per ? g.prompts.get(pid)[made] : null,
          myItem: ['lot', 'sold'].includes(g.phase) && item ? item.maker === pid : false,
          leading: g.phase === 'lot' && g.top ? g.top.pid === pid : false,
          won: g.phase === 'sold' && g.top ? g.top.pid === pid : false,
          myVote: g.votes.get(pid) || null,
          owned: g.items.filter(i => i.owner === pid).map(i => i.name),
          myItemIds: g.phase === 'appraise' ? mine(pid).map(i => i.id) : [],
          rank: ranked(ctx, g.cash).findIndex(s => s.name === ctx.name(pid)) + 1,
        };
      },
      action(pid, type, data) {
        if (type === 'item') {
          if (g.phase !== 'create') return { error: 'The auction already started' };
          const k = mine(pid).length;
          if (k >= per) return { error: 'You already made all your items' };
          const name = clean(data.name, 40), pitch = clean(data.pitch, 100);
          const img = data.img ? ctx.saveImage(data.img) : null;
          if (!name && !img) return { error: 'Give it a name or a drawing' };
          g.items.push({ id: 'i' + ++counter, maker: pid, listing: g.prompts.get(pid)[k], name: name || 'Mystery item #' + counter, pitch, img,
            owner: null, price: 0 });
          if (ctx.pids.every(p => mine(p).length >= per)) startAuction(); else ctx.broadcast();
          return;
        }
        if (type === 'bid') {
          if (g.phase !== 'lot' || Number(data.lot) !== g.lot + 1) return { error: 'Bidding is closed' };
          const item = g.lots[g.lot];
          if (item.maker === pid) return { error: "You can't bid on your own item" };
          if (g.top && g.top.pid === pid) return { error: "You're already the top bidder" };
          const step = Number(data.step);
          if (!S.steps.includes(step)) return { error: 'Bad bid' };
          const amount = (g.top ? g.top.amount : 0) + step;
          if (amount > g.cash.get(pid)) return { error: "You can't afford that" };
          g.top = { pid, amount };
          g.history.push(g.top);
          // a bid in the last seconds pushes the clock back up ("going once…" starts over)
          const left = g.deadline - Date.now();
          if (left < S.extend * 1000) ctx.phase(g, 'lot', S.extend, sold);
          soonBroadcast();
          return { ok: true, amount };
        }
        if (type === 'appraise') {
          if (g.phase !== 'appraise') return { error: 'Appraisal is over' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const item = g.items.find(i => i.id === data.id);
          if (!item) return { error: 'Pick an item' };
          if (item.maker === pid) return { error: "You can't vote for something you made" };
          g.votes.set(pid, item.id);
          if (g.votes.size >= n) appraise(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
