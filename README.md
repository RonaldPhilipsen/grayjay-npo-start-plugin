# Grayjay NPO Start plugin

This plugin shows NPO Start in Grayjay. Grayjay is an app that collects videos from many sources. NPO Start is the video service of the Dutch public broadcasters. This is not a plugin of NPO.

## What the plugin does

- The home feed shows the programme rows, the series rows and the live rows of the NPO Start home page.
- Each series is a channel, so you can subscribe to it. Each season is a playlist, and the whole series is a playlist too.
- Search finds episodes and series. The tab Playlists gives each series as one playlist.
- The title of an episode starts with its number, for example "Afl. 15".
- The channel "NPO Live" holds the live channels. To find it, search for "npo live" and choose the tab Creators.
- A link of `npo.nl/start` opens in the plugin when you paste it in the search box. Grayjay Desktop does this only for videos and live channels, not for series.
- Videos have the subtitles that NPO supplies.
- Free programmes play without a login. With a login, NPO Plus programmes play if your subscription includes them. The description of a programme shows how far you watched.
- With a login, Grayjay can import your progress from NPO when it starts. A programme then resumes where you stopped on the website or in the app of NPO. To use this, turn on "Sync Remote History" in the Grayjay settings of the source.

A title that ends in "(NPO Plus)" needs a subscription.

## Limits

- Grayjay Desktop has no working rewind for the protected live channels (NPO 1, NPO 2, NPO 3, NPO 1 Extra, NPO 2 Extra, NPO Politiek en Nieuws). A click in the progress bar goes to the oldest point, 3 hours back on NPO 1. To go back to the live point, press the right arrow key.
- Most videos have copy protection (Widevine). The player of Grayjay gets the licence from NPO. The plugin does not remove the protection.
- The plugin does not send your progress to NPO.
- The import does not move a position back. NPO gives no dates, so the Grayjay history shows the time of the import.
- A search gives one page of results, with 50 episodes at most.
- The plugin does not play the advertisement that NPO puts before a video.
- NPO does not document its service. If NPO changes it, the plugin can stop working.

## Install the plugin

Use this address. It always gives the latest release:

```
https://git.rphilipsen.nl/ronald245/grayjay-npo-start-plugin/releases/download/latest/NpoConfig.json
```

1. In Grayjay, open the screen Sources.
2. Add a source with its address. On Desktop, choose "Install Source".
3. Paste the address of the plugin, and install the plugin.
4. If the source is off, turn it on with its switch.

## Sign in

1. In Grayjay, open Sources and choose NPO Start.
2. Choose Login. Grayjay opens the login page of NPO.
3. Sign in on that page. The window closes when the login is complete.

You enter your password on the page of NPO. The plugin does not see it. Grayjay keeps the session cookies of `npo.nl`, and the plugin sends them only to `npo.nl`.

If the message "Your NPO login expired. Sign in again." shows, do these steps again. Free programmes continue to play.

## Build the plugin

Before you build, install [mise](https://mise.jdx.dev). mise is a program that installs the tools of a project. You also need `openssl` and `jq` to sign the plugin.

1. Run `mise install` in the main folder. This command installs Node.js, aube, oxlint and oxfmt in the versions that `mise.toml` names. aube is the package manager of this project.
2. Install the dependencies with `aube ci`.
3. Run `aube run build`.

The build writes `NpoConfig.json`, `NpoScript-<version>.js` and `NpoIcon.png` to the folder `build`. Each version of the script has its own name, so a new configuration never points to an old script. The file `SCRIPT_NAME` holds the name. The three files must stay in one folder, because the configuration names the other two with a relative address.

To try the plugin on your own network, run `aube run dev`. This command builds the plugin, serves its files on port 8080 and shows the address. To use another port, set the variable `PORT`.

## Make a signing key

Grayjay verifies the signature of a plugin. You must sign the plugin with your own key.

1. Run this command to make a key.

```
openssl genrsa 2048 | base64 -w 0
```

2. Save the output in a safe place. Never put it in the repository.
3. Export the output as the environment variable `SIGNING_PRIVATE_KEY`.
4. Build the plugin.
5. Run `sh sign.sh "build/$(cat build/SCRIPT_NAME)" build/NpoConfig.json`.

The last command adds the signature and the public key to the file `build/NpoConfig.json`.

## Publish a release

A push to the `main` branch starts the workflow `.forgejo/workflows/release.yml`.

1. [semVersie](https://github.com/RonaldPhilipsen/semVersie) reads the titles of the merged pull requests. The titles must use [Conventional Commits](https://www.conventionalcommits.org). A `feat` title gives a new minor version. A `fix` title gives a new patch version. Other types, such as `chore` or `docs`, give no release.
2. If there is a new version, the workflow builds and signs the plugin files. Grayjay needs a whole number as the version, so the build calculates major × 1000000 + minor × 1000 + patch.
3. The workflow makes a release with the plugin files and puts them on the branch `release`. The install address gives the files of the latest release.
4. If the variable `PLUGIN_S3_URI` is set, another job uploads the files to an S3-compatible bucket.
5. If the secret `GH_RELEASE_TOKEN` is set, another job copies the release to the mirror on GitHub. It adds the files to a draft and then publishes the draft, because GitHub can refuse changes to a public release. The push mirror of Forgejo copies the branches and the tags.

The workflow needs the secrets `SIGNING_PRIVATE_KEY`, `COSIGN_PRIVATE_KEY` and `COSIGN_PASSWORD`.

The secret `GH_RELEASE_TOKEN` is optional. It is a fine-grained token of GitHub that can write to the contents of the mirror repository.

For the optional upload, set these values too:

- `PLUGIN_S3_URI`: the bucket and the folder, with a slash at the end, for example `my-bucket/npo/plugin/`.
- `S3_ENDPOINT`: the address of the S3 server, for example `https://s3.example.org`.
- `S3_REGION`: optional. The default is `us-east-1`.
- The secrets `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`.

The upload job needs a runner with the label `site-runner`.

## Check the signatures

The workflow signs the plugin files with [cosign](https://docs.sigstore.dev/cosign/). To check them, download the plugin files, `SHA256SUMS`, `SHA256SUMS.cosign.bundle` and `cosign.pub` into one folder. Then run these commands in that folder:

```
cosign verify-blob --key cosign.pub --bundle SHA256SUMS.cosign.bundle SHA256SUMS
sha256sum -c SHA256SUMS
```

The first command must print `Verified OK`. The second command must print `OK` for each file.

To make a key pair for the workflow, run `cosign generate-key-pair`. Put the content of `cosign.key` in the secret `COSIGN_PRIVATE_KEY` and its password in `COSIGN_PASSWORD`. Put `cosign.pub` in the main folder of the repository. If the secret key does not match that file, the workflow stops. Never put the private key in the repository.

## Run the tests

Run these commands before you commit. The check workflow runs them too.

```
aube run test
aube run lint
aube run typecheck
aube run format:check
```

The tests use saved replies of NPO in `src/testing/fixtures`. They never call NPO.

## Manual test

The automatic tests do not run the plugin in Grayjay. Before each release, do this test on Android and on Grayjay Desktop.

1. Install the plugin. Make sure that the home feed shows videos.
2. Play a free programme for 30 seconds. Make sure that the picture, the sound and the subtitles work.
3. Play a programme with "(NPO Plus)" in its title. Without a login, the message must name NPO Plus.
4. Sign in. Play the same programme.
5. Search for an episode and for a series. Open the series, load a second page, and subscribe to it.
6. Search for a series and choose the tab Playlists. Open the series. Make sure that it starts with the first episode and that the titles show the episode numbers.
7. Search for "npo live", and open the channel "NPO Live". Play RTV Noord and NPO 1. Make sure that each one starts at the live point.
8. Paste the link of a video of `npo.nl/start` in the search box. Make sure that the video opens.
9. Restart Grayjay after more than one hour. Make sure that the NPO Plus programme still plays.
10. Choose Logout. Make sure that a free programme still plays.

If a step fails, write down the platform and the step.

## Icon

The file `assets/NpoIcon.png` was made for this plugin. It is not a logo of NPO.
