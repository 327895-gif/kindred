// How close are two short "what I want to talk about" lines when they are about the same thing, and when they aren't?
// Hand-written lines, used only to pick the bar in server/talk.js. Never shown in the product. Run: node scripts/talk-calibrate.mjs
import path from 'node:path'
import * as M from '../server/meaning.js'
const P = [
  ['the ending of Silent Hill 3', 'old survival horror games and why they still scare me'], ['my sourdough keeps coming out flat', 'baking bread at home'],
  ['recording train stations at night', 'field recordings and strange ambient sounds'], ['shooting film on a cheap 35mm camera', 'developing black and white photos in my bathroom'],
  ['being homesick after moving abroad', 'living far away from my family'], ['Arsenal this season', 'premier league football'],
  ['learning Japanese from scratch', 'studying kanji every morning'], ['restoring an old motorbike', 'fixing up vintage motorcycles in my garage'],
  ['fear of death', 'what happens after we die'], ['growing tomatoes on a balcony', 'my tiny vegetable garden'],
  ['Radiohead b-sides', 'In Rainbows is a perfect album'], ['writing my first novel', 'getting stuck halfway through a story I am writing'],
  ['quitting my job to do something else', 'changing careers at 30'], ['bouldering', 'indoor climbing problems I cannot finish'],
  ['learning to code games in Godot', 'making a small indie game'], ['birdwatching in the city', 'I saw a kingfisher this morning'],
  ['Studio Ghibli films', 'Spirited Away and other hand drawn animation'], ['knitting socks', 'crochet and yarn projects'],
  ['cant sleep lately', 'insomnia at 3am'], ['chess openings', 'I just hit 1500 elo on chess.com'],
  ['analog synths', 'building a modular synthesizer'], ['first marathon training', 'long distance running'],
  ['black holes', 'space and how strange the universe is'], ['raising twins', 'being a tired parent of toddlers'],
]
const E = new M.Embedder({ cacheDir: path.resolve('.models') })
const v = await E.embed(P.flat()); E.close()
const same = [], diff = []
for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) ((i >> 1) === (j >> 1) ? same : diff).push({ s: M.dot(v[i], v[j]), a: P.flat()[i], b: P.flat()[j] })
same.sort((a, b) => a.s - b.s); diff.sort((a, b) => b.s - a.s)
const q = (a, p) => [...a].sort((x, y) => x.s - y.s)[Math.floor(p * (a.length - 1))].s.toFixed(2)
console.log('same  n', same.length, 'p10/50/90', q(same, .1), q(same, .5), q(same, .9)); console.log('other n', diff.length, 'p50/95/99', q(diff, .5), q(diff, .95), q(diff, .99))
for (const t of [.25, .28, .3, .32, .34, .36, .4]) console.log('bar', t, 'finds', same.filter(x => x.s >= t).length + '/' + same.length, 'wrong', (100 * diff.filter(x => x.s >= t).length / diff.length).toFixed(1) + '%')
console.log('hardest real pairs:'); same.slice(0, 7).forEach(x => console.log(' ', x.s.toFixed(2), x.a, '|', x.b)); console.log('closest unrelated:'); diff.slice(0, 7).forEach(x => console.log(' ', x.s.toFixed(2), x.a, '|', x.b))
E.close()
