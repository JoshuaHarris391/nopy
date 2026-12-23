# Changelog

## [0.12.0](https://github.com/JoshuaHarris391/nopy/compare/v0.11.2...v0.12.0) (2026-12-23)


### Features

* **chat:** continue an entry's conversation instead of starting another ([fcce93b](https://github.com/JoshuaHarris391/nopy/commit/fcce93b85dfb9c7002edd36e4978761c7c798a4e))
* **chat:** give the companion's page a way forward without a provider ([f2d7cf0](https://github.com/JoshuaHarris391/nopy/commit/f2d7cf0c5dbd67ed1c4ea5b06d0403377c7ffa55))
* **chat:** keep the page still when the next message is sent ([d28c162](https://github.com/JoshuaHarris391/nopy/commit/d28c162734deb0ace30a517e4af391df59458a67))
* **chat:** let a reply appear word by word ([c544ac2](https://github.com/JoshuaHarris391/nopy/commit/c544ac2c1d794098b585ba2ecbdfe4d92dd1ab60))
* **chat:** let the words of a reply float into place ([3c7e052](https://github.com/JoshuaHarris391/nopy/commit/3c7e052a4c6a92b86b6cd5cecf47f4c03b41eb36))
* **chat:** let words drift in from the right through green ([ad92d51](https://github.com/JoshuaHarris391/nopy/commit/ad92d515b0cdc81a6e289a10029f80f5f4e75b0d))
* **chat:** link conversations to entries by id ([320b864](https://github.com/JoshuaHarris391/nopy/commit/320b86484d82b0bc795a3cc19b6443d79f04cb73))
* **chat:** list every conversation by what the writer last said ([aba0b7c](https://github.com/JoshuaHarris391/nopy/commit/aba0b7c5caaab92a938cf13889d2c51013391d8b))
* **chat:** one column for the companion's page, and a conversation list that opens over it ([0ce458a](https://github.com/JoshuaHarris391/nopy/commit/0ce458ac4f072222c9403db65cd265f39450387b))
* **chat:** open where the writer left off, in plain words and the companion's own face ([519d3ed](https://github.com/JoshuaHarris391/nopy/commit/519d3ede6930486b1efce1a5d1f15f1455838330))
* **chat:** put the writer's words in round boxes, quieter than a larger reply ([e848ca7](https://github.com/JoshuaHarris391/nopy/commit/e848ca77f8689ad8babb6d083e548f3f56bc0159))
* **chat:** say what the companion reads, from the code that builds the prompt ([062e4a6](https://github.com/JoshuaHarris391/nopy/commit/062e4a6647897f14285cdd6b052144e30d6f0c5f))
* **chat:** scroll once for a reply, with its first line at the top ([5538d83](https://github.com/JoshuaHarris391/nopy/commit/5538d8327a931d5ab6b6d089c33f19124110ceba))
* **chat:** speak of an untitled entry by its day ([487ecb2](https://github.com/JoshuaHarris391/nopy/commit/487ecb246ce5adbe6366bf28fcaf99027f1c9c60))
* **chat:** start a conversation from a box on the page of conversations ([18c6864](https://github.com/JoshuaHarris391/nopy/commit/18c686450f38fedba548e79f3ed5d26730fdd849))
* **chat:** try a message again when its reply failed or was stopped ([87a934c](https://github.com/JoshuaHarris391/nopy/commit/87a934c57172bcc6191c0986f2b572b4adf71e36))
* **companion:** give a conversation a quiet page of its own ([ad14489](https://github.com/JoshuaHarris391/nopy/commit/ad144896ce65ed708de46d4271a37671fb410b73))
* **companion:** give past conversations a page and each conversation an address ([2e46433](https://github.com/JoshuaHarris391/nopy/commit/2e464335f3294d0863e32a379a74ad664d696da0))
* **companion:** say in words where a conversation stopped, and when ([a635995](https://github.com/JoshuaHarris391/nopy/commit/a63599591ffd1edb0e970274ae57b2c0c5f02b77))
* **companion:** say what goes with your words in one line under the message box ([ece91f3](https://github.com/JoshuaHarris391/nopy/commit/ece91f386658418055339875e2442ce60223bd46))
* **context:** choose and order what is read with buttons as well as by dragging ([89776fe](https://github.com/JoshuaHarris391/nopy/commit/89776fe9a1d17714abf6798fc5c03a937fa38478))
* **context:** say what nopy reads in words, and what will be left out ([a24ab8e](https://github.com/JoshuaHarris391/nopy/commit/a24ab8ec8a916b9c9b0206e1425656f4e31d9d3d))
* **desktop:** save before quitting with Cmd+Q on macOS ([b75cd8e](https://github.com/JoshuaHarris391/nopy/commit/b75cd8ecb32a5801417ca36420e288ebb9b8b80d))
* fetch the list of model sizes only for a hosted provider ([1f1ebd9](https://github.com/JoshuaHarris391/nopy/commit/1f1ebd96e50664e3940712398227e5ac9f3cfd76))
* **insights:** notice when an entry was rewritten after indexing ([21b997d](https://github.com/JoshuaHarris391/nopy/commit/21b997dcc781e4b27779c04b95372b33506788eb))
* **insights:** say what nopy is doing in plain words ([bcba1a4](https://github.com/JoshuaHarris391/nopy/commit/bcba1a47fee6d5a4f2dfb46cdc5e1c97b98236db))
* **insights:** update insights from the page and explain gaps in one line ([b44ff8c](https://github.com/JoshuaHarris391/nopy/commit/b44ff8cc13a787ed8d11e6e51ed9d5ac31362ea0))
* **journal:** call an untitled entry by its date ([c8939cd](https://github.com/JoshuaHarris391/nopy/commit/c8939cd12606fada531b60bd749d4e724640b536))
* **journal:** hide tags on the cards of a month in private mode ([8378b77](https://github.com/JoshuaHarris391/nopy/commit/8378b77f017d21f6dd4b4cbaca41876400f78c5b))
* **journal:** keep the title and the line being written in view in small windows ([4460d47](https://github.com/JoshuaHarris391/nopy/commit/4460d47fd313bd63b7ab70c748a6af75ce00c6ab))
* **journal:** move an entry's details, insights and deletion into one menu ([58b2ad0](https://github.com/JoshuaHarris391/nopy/commit/58b2ad084130f7e29e3ac31515fbfdb11803ec21))
* **journal:** move the list of all entries into the journal ([3ee64f3](https://github.com/JoshuaHarris391/nopy/commit/3ee64f3054ed37d18ae479f77aac572fe5156b4a))
* **journal:** open a new entry ready for the first word and quiet its header and footer ([9f4932e](https://github.com/JoshuaHarris391/nopy/commit/9f4932e7cd85e879dcc1e5803777f27566e94be2))
* **journal:** preview entries as plain words on their cards ([a008af4](https://github.com/JoshuaHarris391/nopy/commit/a008af4b51b2467869c3fccad7864be9e70d4d8b))
* **journal:** put the month page and the shelf in the wide frame ([800fbb9](https://github.com/JoshuaHarris391/nopy/commit/800fbb9e1ee4695b2f951b7d09adb79ae91bb4d3))
* **journal:** remember the size of an entry's text ([2b0852c](https://github.com/JoshuaHarris391/nopy/commit/2b0852cc9a3a11f3b5a0abc54ff9f607aebbfaa3))
* **journal:** say when an entry could not be saved after leaving it ([b9d59fd](https://github.com/JoshuaHarris391/nopy/commit/b9d59fd201730f16326fec1d777d9bd8b1bdd828))
* **launch:** open the only journal without asking ([da3ffcc](https://github.com/JoshuaHarris391/nopy/commit/da3ffcca01a8e62dbdea120eeac53a346d8a0036))
* **llm:** let a chat reply be stopped ([d32f4a5](https://github.com/JoshuaHarris391/nopy/commit/d32f4a58c68743d680783533e5ef1a36c3384a32))
* **profile:** give the page one column, a quiet header and an empty page that explains itself ([8807168](https://github.com/JoshuaHarris391/nopy/commit/8807168cc99137dfe2ea6033dfd6a40dfb840a9e))
* **profile:** let the only profile be removed ([bccdf2d](https://github.com/JoshuaHarris391/nopy/commit/bccdf2d86c153cbed713a64e7a13d56bf02ee896))
* **profile:** show progress and Stop above the game, and never update insights unasked ([9ae75dd](https://github.com/JoshuaHarris391/nopy/commit/9ae75ddc7064ddf24ea3e683aaf09147e49f6567))
* **settings:** explain insights and profile, and ask before rebuilding ([923b9cc](https://github.com/JoshuaHarris391/nopy/commit/923b9cca659b94b0b4b511223e329e88e8df7b93))
* **settings:** let links open Settings at one section ([f43ea42](https://github.com/JoshuaHarris391/nopy/commit/f43ea42943e6466dbeeff65ef9be11f8c68100e8))
* **settings:** line Settings up with the other pages and say where text goes ([b08181f](https://github.com/JoshuaHarris391/nopy/commit/b08181fb82f96fbfb84b6a10c0347c576a6f4987))
* **shell:** leave a conversation alone in the window ([7ae96cf](https://github.com/JoshuaHarris391/nopy/commit/7ae96cfe7858c001888920923f92dd3cda51d59c))
* ship the typefaces with the app ([0d4249f](https://github.com/JoshuaHarris391/nopy/commit/0d4249f7b4740b1102268f5b25177a90ccfdc986))
* **sidebar:** group the pages and show notices and running work there ([023606f](https://github.com/JoshuaHarris391/nopy/commit/023606f1aab204c57917f520d960e322fff0e7b3))
* **ui:** add size, surface and readable text colour tokens ([943745c](https://github.com/JoshuaHarris391/nopy/commit/943745c6df7b9cd1da67b5f7e4f06dd394a06e65))
* **ui:** line titles up with their content in a shared page frame ([cbdb523](https://github.com/JoshuaHarris391/nopy/commit/cbdb52378c61609412adab4bf37de70e6737ed18))
* **ui:** move notices under the header and announce them ([e7b2c5b](https://github.com/JoshuaHarris391/nopy/commit/e7b2c5beb732bcad4e349454247df67a2207a991))


### Bug Fixes

* **anthropic:** show what Anthropic said without the response around it ([4b8aebc](https://github.com/JoshuaHarris391/nopy/commit/4b8aebcd3f497cffd6c3b911c81abb9dd29c3a3a))
* **chat:** ask before deleting a conversation and make rename reachable by keyboard ([37384c5](https://github.com/JoshuaHarris391/nopy/commit/37384c5bc3ceb3318f05684b682aa6bb74647d5c))
* **chat:** forget an entry's text when the entry is deleted ([8849e53](https://github.com/JoshuaHarris391/nopy/commit/8849e53a15a09fa9df09d3f200c16b40d2377197))
* **chat:** keep a change made while the conversations are being written ([bba0011](https://github.com/JoshuaHarris391/nopy/commit/bba00114b4c7d6e3c1b1e42f04948fe31ced5fa7))
* **chat:** keep asterisks and the time out of words that are still appearing ([9c5ef31](https://github.com/JoshuaHarris391/nopy/commit/9c5ef310cadbfe921cdcc4be6e049510abdaa247))
* **chat:** keep each reply in the conversation it was asked in ([8d44e5e](https://github.com/JoshuaHarris391/nopy/commit/8d44e5e8f2349b264e701d947d9ce6407d5e5a18))
* **chat:** keep tags and quotes out of conversation names ([162bd8d](https://github.com/JoshuaHarris391/nopy/commit/162bd8d3fcd8d82f698f794307015ff9c55af50f))
* **chat:** keep the writer's name for a conversation, and unsent words where they were written ([0cf5411](https://github.com/JoshuaHarris391/nopy/commit/0cf5411e271789f249bb06cffc92dbb3d7659635))
* **chat:** let a conversation begin with its first words ([a3df017](https://github.com/JoshuaHarris391/nopy/commit/a3df017f72637119ce1c68593ccd694101b063f7))
* **chat:** let words come up at the page's own pace ([ea580b4](https://github.com/JoshuaHarris391/nopy/commit/ea580b403554769b63c6f31352d1e6bc2335a331))
* **chat:** say so when a conversation cannot be started ([6b3a595](https://github.com/JoshuaHarris391/nopy/commit/6b3a5951cbd8188f9cfc3ead4d87634cf532df24))
* **chat:** stop replies and titles when private mode is turned on ([d51d7c1](https://github.com/JoshuaHarris391/nopy/commit/d51d7c1c8f3fe402526efd7d81a1972d8130483f))
* **companion:** leave nopy's own opening message out of what has no room ([b061fd9](https://github.com/JoshuaHarris391/nopy/commit/b061fd900868e3fe89544f535aad166b8fa775aa))
* **companion:** reach the end of a reply and rest there ([6a21f87](https://github.com/JoshuaHarris391/nopy/commit/6a21f877570525ddf6da8b128f6acc6f674ea7af))
* **companion:** style headings and quotes in replies ([bd0a2cf](https://github.com/JoshuaHarris391/nopy/commit/bd0a2cf70910178292294ebd4c77ef6b1c83ec5c))
* **context:** ask before discarding a changed note ([a58bbb0](https://github.com/JoshuaHarris391/nopy/commit/a58bbb06fc87d9f10a2a203890ec5ec10a371d5f))
* **context:** give cards room for a long title beside the left out mark ([d794b36](https://github.com/JoshuaHarris391/nopy/commit/d794b3629b0bca2210273328e12d77ebe9b8d46b))
* **insights:** stop an update when the journal is changed ([61d5662](https://github.com/JoshuaHarris391/nopy/commit/61d5662de5fce7bd9d7dd082dc51c57ec698e57f))
* **journal:** keep a cleared mood empty when insights are updated ([79ecac3](https://github.com/JoshuaHarris391/nopy/commit/79ecac3e6ac2086801aa352fe01a42aa8e839a8b))
* **journal:** keep the open month and the way back in sight in a small window ([d6b645e](https://github.com/JoshuaHarris391/nopy/commit/d6b645ed4a7cb5699a29c2ddfa552a42525196b3))
* **journal:** keep the year readable when the trail runs short ([165ab7f](https://github.com/JoshuaHarris391/nopy/commit/165ab7f210966705e67065bd89299c09064d3b4b))
* **journal:** let a mood be cleared and keep the mood row still ([8ad1a41](https://github.com/JoshuaHarris391/nopy/commit/8ad1a41aaf6f053400eb84186cc437d12304b58b))
* **journal:** name the file browser of the system nopy runs on ([c378fc4](https://github.com/JoshuaHarris391/nopy/commit/c378fc4ed18912e6f96a161a882e434660363426))
* **journal:** quiet the list's rules in dark mode and give titles more room ([9863758](https://github.com/JoshuaHarris391/nopy/commit/9863758282501328172e685265eecad0fea69e4e))
* **journal:** return to the entry, not a blank page, when going back ([769924a](https://github.com/JoshuaHarris391/nopy/commit/769924a2038564f587e089b1ebd08839c4a0b759))
* **journal:** save every word on every way out of an entry ([3288215](https://github.com/JoshuaHarris391/nopy/commit/3288215abf7ff2035ef611978ac4d745b1df6d2c))
* **journal:** send an older entry's link to where insights are updated ([477f5fe](https://github.com/JoshuaHarris391/nopy/commit/477f5fee9b18617d86e006c318858bce65ce0825))
* **journal:** shorten the way back before the month in a narrow window ([c2de625](https://github.com/JoshuaHarris391/nopy/commit/c2de6253635435a630f4081cc67f568ae1f213cd))
* **launch:** name the insights a profile is written from in the welcome text ([0b3907f](https://github.com/JoshuaHarris391/nopy/commit/0b3907f99804d62a519e34a1494a1c9ad7334c75))
* **launch:** put the journal in use back on a list that lost track of it ([2000b79](https://github.com/JoshuaHarris391/nopy/commit/2000b79711b98ac4d7bf89df5bc997b3a45c7406))
* **launch:** remember every journal that is opened ([37f9b04](https://github.com/JoshuaHarris391/nopy/commit/37f9b04e956ef6d1f3e6493c39aaf6185bb3fafa))
* **launch:** say everything that a hosted provider is sent ([df551b8](https://github.com/JoshuaHarris391/nopy/commit/df551b8de5fb70cc581a8d980afbd73bb781395d))
* limit what the desktop window may run and contact ([34f86a3](https://github.com/JoshuaHarris391/nopy/commit/34f86a366aa51a561d598e902b7fda35883b0655))
* **profile:** read rewritten entries again when a profile is revised ([deb43d2](https://github.com/JoshuaHarris391/nopy/commit/deb43d255890d666528a91ff7fe75cae49c5a0ec))
* **profile:** stop writing a profile when private mode goes on ([63fbef3](https://github.com/JoshuaHarris391/nopy/commit/63fbef3f6b17e975c0f21adf8a73652df6e24b2e))
* send Escape and Tab to the top dialog only ([942e956](https://github.com/JoshuaHarris391/nopy/commit/942e956b16d2f1621ede8f6cc141a71bff21d7ba))
* **settings:** keep the remembered place on Back between sections ([23d7adf](https://github.com/JoshuaHarris391/nopy/commit/23d7adf6fc2c626509cb704aefe8faa1ca57cef5))
* **settings:** report an indexing run only on the button that started it ([8ebbef1](https://github.com/JoshuaHarris391/nopy/commit/8ebbef174102f7405494819d110207d6a82855b8))
* **settings:** say what leaves the device and what private mode hides ([9042cd6](https://github.com/JoshuaHarris391/nopy/commit/9042cd6c6161edab7465fb1f4a8e4f14adc686b0))
* **settings:** use the app's own names and say what a local address can reach ([0fbede6](https://github.com/JoshuaHarris391/nopy/commit/0fbede6e5be57ad12c84c338eddea4ef186d2bac))
* show HTML in AI text as text ([55b41f2](https://github.com/JoshuaHarris391/nopy/commit/55b41f2e1f40f706b426be0685ed1d674975dfcc))
* **sidebar:** move focus to the button that undoes the fold ([723dd36](https://github.com/JoshuaHarris391/nopy/commit/723dd36d96d7c4a02fa6381d6e53dd84664e6031))
* **sidebar:** name the provider that is set up and link to its settings ([5114de6](https://github.com/JoshuaHarris391/nopy/commit/5114de610f06a6c186c5ddc51eea6c3811919155))
* **sidebar:** remember the fold and keep narrow windows from changing it ([0f85d20](https://github.com/JoshuaHarris391/nopy/commit/0f85d20d3a88d71d66a8866ac5cfcc319f2faa01))
* **ui:** give the new journal name field a background ([d48d76c](https://github.com/JoshuaHarris391/nopy/commit/d48d76cc5b9259d41179013cdf14dbc881a3984f))
* **ui:** make all small text readable in both themes ([1801a42](https://github.com/JoshuaHarris391/nopy/commit/1801a42eaa6e536d39c97f9397696cb5c670dfa2))

## [0.11.2](https://github.com/JoshuaHarris391/nopy/compare/v0.11.1...v0.11.2) (2026-12-21)


### Bug Fixes

* **ci:** build macOS release binaries on the macos-15 runner ([5a3f7b7](https://github.com/JoshuaHarris391/nopy/commit/5a3f7b75d337a7c09c9e19118b00d0bcd0c5632c))

## [0.11.1](https://github.com/JoshuaHarris391/nopy/compare/v0.11.0...v0.11.1) (2026-11-12)


### Bug Fixes

* retry at a lower output cap for models with a small output limit ([9248073](https://github.com/JoshuaHarris391/nopy/commit/92480737fee1333e2b9c0fb9272464191e7e0aa1))
* save index records when the model thinks first and report failed runs ([aec98ab](https://github.com/JoshuaHarris391/nopy/commit/aec98ab7011b99ff1b837717a90372e38a51e92c))

## [0.11.0](https://github.com/JoshuaHarris391/nopy/compare/v0.10.0...v0.11.0) (2026-10-02)


### Features

* add Venice AI as a hosted provider ([ee16371](https://github.com/JoshuaHarris391/nopy/commit/ee1637109035b385798df7db9d2b87a7d30efa8c))
* report Venice cache usage and send prompt_cache_key ([c8647d7](https://github.com/JoshuaHarris391/nopy/commit/c8647d709d8ff4bf4096e377d271e366693af0e4))

## [0.10.0](https://github.com/JoshuaHarris391/nopy/compare/v0.9.0...v0.10.0) (2026-09-17)


### Features

* add a back arrow that returns to the previous page as it was left ([df9c1d3](https://github.com/JoshuaHarris391/nopy/commit/df9c1d3e836b5f70f7ae455ac0aefd6c8ac39791))
* choose incremental or full profile build from the Profile page ([337236f](https://github.com/JoshuaHarris391/nopy/commit/337236f61b293fa6ca4f9abfb2058c3134a5e06c))
* prioritise writer mood and tier profile records ([810f1eb](https://github.com/JoshuaHarris391/nopy/commit/810f1eb1bbf81d39de0ef57d79837850161babf8))
* split Profile into Profile and Insights with scope and version history ([be74ee1](https://github.com/JoshuaHarris391/nopy/commit/be74ee141e6a3956754819c56f78df39c0e240df))
* structured entry index and summaries-only profile generation ([7bed5ed](https://github.com/JoshuaHarris391/nopy/commit/7bed5eddd70f756e765598560d44f50353ee1c1a))


### Bug Fixes

* keep the emotions heatmap ramp legend clear of the period labels ([172a0c2](https://github.com/JoshuaHarris391/nopy/commit/172a0c2d8838800d6e3e6107d59d165009f67faf))


### Performance Improvements

* fit the summary profile input to the lightweight model's window ([e63229e](https://github.com/JoshuaHarris391/nopy/commit/e63229e2f29f19a589d4630b482abd062b2e85a3))

## [0.9.0](https://github.com/JoshuaHarris391/nopy/compare/v0.8.0...v0.9.0) (2026-09-16)


### Features

* add private mode that hides every AI surface ([8b1e46a](https://github.com/JoshuaHarris391/nopy/commit/8b1e46a1f94ef635df645952f248b32b5b185b0a))
* filter the index by year and month ([e6b2c07](https://github.com/JoshuaHarris391/nopy/commit/e6b2c070f0191237b14a8f2f27360590a5d89836))
* organise the journal into yearly books with month tabs and page flipping ([71db8b1](https://github.com/JoshuaHarris391/nopy/commit/71db8b131461c643ad74abf708f037f710f2b4df))
* turn journal pages with a weighted card carousel ([13191e6](https://github.com/JoshuaHarris391/nopy/commit/13191e6904c72b53c5949f30de82bffe5e2ff434))


### Bug Fixes

* prevent journal entry filename collisions from overwriting other entries ([984effb](https://github.com/JoshuaHarris391/nopy/commit/984effb480141feda2b17ed4e423f10ed7118db3))

## [0.8.0](https://github.com/JoshuaHarris391/nopy/compare/v0.7.1...v0.8.0) (2026-06-26)


### Features

* cache Anthropic chat system prompt and conversation prefix ([9a30d1f](https://github.com/JoshuaHarris391/nopy/commit/9a30d1f2b986e20285cf2123bb0772e19d5f01bd))
* show billed chat token usage in header with a settings toggle ([7095149](https://github.com/JoshuaHarris391/nopy/commit/70951497b20474c70710d0411d4da82586ebc004))


### Bug Fixes

* show chat usage as a single cache-adjusted billed-token total ([62ba467](https://github.com/JoshuaHarris391/nopy/commit/62ba4673f785a149c49b6443d75df4064bde7668))

## [0.7.1](https://github.com/JoshuaHarris391/nopy/compare/v0.7.0...v0.7.1) (2026-06-13)


### Bug Fixes

* remove breakup therapy agent ([ad2b55f](https://github.com/JoshuaHarris391/nopy/commit/ad2b55f4637cf123c7d6a7f6176008b2443f6548))
