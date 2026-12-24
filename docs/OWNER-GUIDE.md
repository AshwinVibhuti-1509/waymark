# WAYMARK in plain words

For Ashwin, and for anyone who has to explain WAYMARK without reading the code.

## The problem

New students and guests do not know where things are. At events, paper signs help, until a corridor
closes. Then nobody knows which signs are now wrong. WAYMARK solves both: it shows people the way, and it
tells organizers exactly which signs to change.

## How it is used

**Participant**

1. **Explore.** Search a place on the campus map, tap **Directions**, then **Start** for one step at a time.
2. **Tasks.** See what there is to do at an event. Open a task, get directions, tick it off.

**Host**

1. **Create event**: a name and the time. It takes place on the RVCE campus.
2. **Add activity**: what people should do, where, and when. Without a time it is a task for any time.
3. **Progress** shows what was ticked off in this browser.
4. **Toolkit** generates signs, tests them, and shows what changes when a corridor closes.
5. **Advanced** is the full editor. You can explain WAYMARK without it.

## Two-minute demonstration

| Do | Say |
| --- | --- |
| Open the start page | "WAYMARK has two sides: people who take part, and people who organize." |
| Participant. Search *New Library*, tap **Directions** | "This is the real campus, from OpenStreetMap. I walked these paths myself." |
| Search *Physics* | "It knows that Physics is on the second floor of Chemical Engineering." |
| **Tasks**, open *Find the New Library*, tap **Directions** | "This day is made up, but the places are real. Each task says what to do and leads there." |
| **Host**, **Create event**, add one activity | "Planning an event on campus takes a minute. It is stored in this browser." |
| **Toolkit**, **Generate signs** | "From the venue's layout it works out 44 signs." |
| **Check visitor journeys** | "It walks 120 journeys by the signs alone. 114 arrive. The other six have no route without steps, and it says so." |
| **Close it** | "Now a corridor closes: 11 signs to reprint, 6 to take down, 27 to keep. That is the part nobody can do by hand." |

## What is real and what is not

| Real | Made up |
| --- | --- |
| The campus map, 23 places with directions, 20 paths you walked | *Campus welcome day*: real places, but no such day is planned |
| | KINETICA 2027: its venue, teams, activities and distances |
| Events you create yourself | |
| Every number in the toolkit: computed at that moment | |

## How it works

```mermaid
flowchart LR
  A[Layout: places and paths] --> B[Route finder]
  B --> C[Directions for people]
  B --> D[Sign generator]
  D --> E[Lost Visitor Test]
  D --> F[Sign changes when a corridor closes]
```

- **Directions.** The campus is a set of 45 points joined by 48 path sections. The route finder looks for the
  shortest chain of sections. It may offer a second way if that one makes sense.
- **Signs.** For every start and every place, WAYMARK finds the route and notes at each junction which way to turn.
  People who come from different sides need different arrows, so each side gets its own sign.
- **Lost Visitor Test.** It pretends to be a visitor who knows nothing and follows only the signs. If a junction does not
  say where to go, the visitor is lost, and WAYMARK names the spot.
- **When a corridor closes**, it generates all signs again and compares them with the old ones.
- **Your position**, if you ask for it, is put on the map from the phone's own reading, with a circle for its uncertainty.
  Phones are often wrong by 10 to 25 metres between buildings, so it does not steer the directions. Before you show
  it to anyone, check it at a few places on campus: Main Gate, Admin Block, Big Mingos, New Library.

There is no AI in the app. The same input always gives the same result.

## What it cannot do

- **Nothing is shared.** Events and ticks stay in one browser. A host does not see what others tick. To move an event,
  save it as a file and open it on the other device. Sharing would need a server and accounts.
- **RVCE distances and times are not shown**, because nobody measured them. Step-free access is not checked.
- **Directions end beside a building**, not at its door.
- **Ten places have no directions yet**, such as MCA and MM Foods, because their paths are not confirmed.
- **Never tried** with a real phone outdoors, or with printed signs on campus.

## Questions you may get

- *What can it do that Google Maps cannot?* It knows what is inside a building, and it plans the signs on the walls of an
  event and says which ones a change makes wrong.
- *Why no distances on campus?* Nobody has measured them. WAYMARK leaves out what it does not know.
- *Why are hostels not searchable?* Guests have no business there.
- *Is this official?* No, it is an independent student project.
- *Does it track people?* No. The position is shown only on request, on the person's own device, and is not stored or sent.
- *Did AI build it?* AI tools wrote much of the code, as `AI_DISCLOSURE.md` says. You set the goals, walked the paths and
  corrected the map.
- *How do you know it is right?* Tests compare every campus route with a second, independent calculation.

## Where things are

| What | Where |
| --- | --- |
| Start page | `src/app/Landing.tsx` |
| Campus map | `src/app/AtlasHome.tsx`, `src/components/RvceAtlasMap.tsx` |
| Tasks | `src/participant/Tasks.tsx` |
| Host pages and toolkit | `src/host/` |
| Events and ticks | `src/events/` |
| Route finder, signs, test | `src/core/` |
| Campus paths and names | `examples/campus/rvce-confirmed/` |
| Advanced editor | `src/organizer/` |

## Three words

- **Checkpoint**: a spot with a QR code where someone can start. None is installed at RVCE.
- **Compile**: to generate all signs from the layout.
- **Step-free**: without stairs, for wheelchairs and prams. Only stated where someone confirmed it.
