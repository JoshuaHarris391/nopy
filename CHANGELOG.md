# Changelog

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
