<template>
  <div ref="root" class="card profile">
    <!-- small screens: title and explanation are in the head of the sheet -->
    <div v-if="!sheet" class="pf-head">
      <h3 id="sk-more-title">Mehr Angaben</h3>
      <KarteMoreInfo />
    </div>
    <div class="pf-state" :class="{ none: !store.adjusted.value }" aria-live="polite">
      <template v-if="store.adjusted.value">
        <span class="src in" aria-hidden="true" />
        <b>{{ adjustedText }}</b>
      </template>
      <template v-else>
        <span class="src est" aria-hidden="true" />
        Alles Annahmen
      </template>
      <button v-if="entered" type="button" @click="store.resetMore()">zurücksetzen</button>
    </div>

    <div
      v-for="group in groups"
      :id="`sk-grp-${group.id}`"
      :key="group.id"
      class="grp"
      :class="{ open: isOpen(group), off: group.off }"
    >
      <button
        type="button"
        :disabled="group.off"
        :aria-expanded="isOpen(group)"
        :aria-controls="`sk-grp-body-${group.id}`"
        @click="toggle(group.id)"
      >
        <i class="dot" :class="group.state" aria-hidden="true" />
        <span class="t"
          >{{ group.title }}<span class="s">{{ group.summary }}</span></span
        >
        <span v-if="!group.off" class="chev"><KarteIcon name="chevron" /></span>
      </button>
      <div v-if="isOpen(group)" :id="`sk-grp-body-${group.id}`" class="body">
        <!-- a person: salary, age, confession -->
        <template v-if="group.id === 'p1' || group.id === 'p2'">
          <template v-for="index in [group.id === 'p1' ? 0 : 1]" :key="index">
            <div class="fl">
              <label :for="`sk-m-income-${index}`">Bruttolohn <em>pro Jahr</em></label>
              <KarteAmount
                :id="`sk-m-income-${index}`"
                :model-value="store.personIncome(index) || undefined"
                :max="store.personIncomeMax(index)"
                placeholder="0"
                @update:model-value="store.setPersonIncome(index, $event)"
              />
            </div>
            <p v-if="married" class="sumline">
              <span>Haushalt zusammen</span>
              <b class="num">CHF {{ chf(householdIncome) }}</b>
            </p>
            <div class="fl">
              <div class="lab">
                <span :id="`sk-m-age-${index}`">Alter</span>
                <span v-if="person(index).age === undefined" class="src est tag">Annahme</span>
                <KarteInfo label="Erklärung: Alter">
                  Bestimmt die angenommene Pensionskasse: Die Altersgutschrift steigt mit dem Alter,
                  ab 66 nehmen wir keine Pensionskasse mehr an. Sobald du das Alter änderst, gilt es
                  als eingegeben.
                </KarteInfo>
              </div>
              <div class="stepper sm" role="group" :aria-labelledby="`sk-m-age-${index}`">
                <button
                  type="button"
                  aria-label="Ein Jahr jünger"
                  :disabled="ageOf(index) <= limits.age[0]"
                  @click="store.patchPerson(index, { age: ageOf(index) - 1 })"
                >
                  <KarteIcon name="minus" />
                </button>
                <output aria-live="polite">{{ ageOf(index) }}</output>
                <button
                  type="button"
                  aria-label="Ein Jahr älter"
                  :disabled="ageOf(index) >= limits.age[1]"
                  @click="store.patchPerson(index, { age: ageOf(index) + 1 })"
                >
                  <KarteIcon name="plus" />
                </button>
              </div>
            </div>
            <div class="fl">
              <div class="lab">
                <span :id="`sk-m-conf-${index}`">Konfession</span>
                <span v-if="person(index).confession === undefined" class="src est tag"
                  >Annahme</span
                >
                <KarteInfo label="Erklärung: Konfession">
                  Für die Kirchensteuer. Ohne Angabe rechnen wir ohne Kirchensteuer.
                </KarteInfo>
              </div>
              <div class="seg sm" role="group" :aria-labelledby="`sk-m-conf-${index}`">
                <button
                  v-for="option in confessions"
                  :key="option.value"
                  type="button"
                  :title="option.title"
                  :aria-pressed="confessionOf(index) === option.value"
                  @click="store.patchPerson(index, { confession: option.value })"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>
          </template>
        </template>

        <!-- children: age, childcare under 14, in education from 16 -->
        <template v-else-if="group.id === 'kinder'">
          <div v-for="(kid, index) in kids" :key="index" class="kid">
            <span class="micro">Kind {{ index + 1 }}</span>
            <div>
              <div class="lab">
                <span :id="`sk-m-kid-age-${index}`">Alter</span>
                <span v-if="!kid.ageEntered" class="src est tag">Annahme</span>
              </div>
              <div class="stepper sm" role="group" :aria-labelledby="`sk-m-kid-age-${index}`">
                <button
                  type="button"
                  aria-label="Ein Jahr jünger"
                  :disabled="kid.age <= limits.childAge[0]"
                  @click="store.patchKid(index, { age: kid.age - 1 })"
                >
                  <KarteIcon name="minus" />
                </button>
                <output aria-live="polite">{{ kid.age }}</output>
                <button
                  type="button"
                  aria-label="Ein Jahr älter"
                  :disabled="kid.age >= limits.childAge[1]"
                  @click="store.patchKid(index, { age: kid.age + 1 })"
                >
                  <KarteIcon name="plus" />
                </button>
              </div>
            </div>
            <div v-if="kid.age < CARE_BELOW_AGE" class="fl">
              <div class="lab">
                <label :for="`sk-m-care-${index}`">Betreuung <em>im Jahr</em></label>
                <KarteInfo v-if="index === 0" label="Erklärung: Betreuung">
                  Kosten für Kita, Hort oder Tagesfamilie. Abziehbar für Kinder unter 14 Jahren.
                </KarteInfo>
              </div>
              <KarteAmount
                :id="`sk-m-care-${index}`"
                :model-value="kid.care"
                :max="limits.care"
                placeholder="0"
                @update:model-value="store.patchKid(index, { care: $event })"
              />
            </div>
            <label v-else-if="kid.age >= EDUCATION_FROM_AGE" class="check">
              <input
                type="checkbox"
                :checked="kid.education"
                @change="
                  store.patchKid(index, { education: ($event.target as HTMLInputElement).checked })
                "
              />
              in Ausbildung
            </label>
            <span v-else />
          </div>
        </template>

        <!-- pension fund: the assumption, an own amount or none -->
        <template v-else-if="group.id === 'pk'">
          <p v-if="!earners.length" class="hint first">Kein Lohn, keine Pensionskasse.</p>
          <div v-else class="lab solo">
            Beitrag im Jahr
            <KarteInfo label="Erklärung: Pensionskasse" title="Pensionskasse">
              <p>
                Annahme wie im Steuerrechner der ESTV: das gesetzliche Minimum (BVG) für deinen Lohn
                und dein Alter, dazu 3,5 % vom Lohn über dem BVG-Maximum. Deine Kasse kann mehr oder
                weniger abziehen.
              </p>
              <p>Deinen Beitrag findest du im Lohnausweis, Ziffer 10.1.</p>
              <p>
                Nach dem Pensionsalter (wir rechnen mit 65, Frauen der Jahrgänge bis 1963: früher)
                nehmen wir keine Pensionskasse mehr an. Noch in der Pensionskasse versichert? Dann
                «Eigener Betrag», auch mit CHF 0. «Keine Pensionskasse» gilt nur ohne Versicherung.
              </p>
              <p>
                Ohne Pensionskasse darfst du in die Säule 3a bis 20 % des Erwerbseinkommens (Lohn
                nach AHV- und ALV-Beiträgen) einzahlen, höchstens CHF 36’288 im Jahr (2026).
              </p>
            </KarteInfo>
          </div>
          <template v-for="index in earners" :key="index">
            <div v-if="earners.length > 1" class="micro who">Person {{ index + 1 }}</div>
            <div role="radiogroup" :aria-label="`Pensionskasse${personSuffix(index)}`">
              <button
                type="button"
                class="opt"
                role="radio"
                :class="{ on: pensionMode(index) === 'estimate' }"
                :aria-checked="pensionMode(index) === 'estimate'"
                @click="store.setPensionMode(index, 'estimate')"
              >
                <i aria-hidden="true" />
                <span><b>Annahme</b><span>Schätzung wie ESTV</span></span>
                <strong>{{ estimateText(index) }}</strong>
              </button>
              <button
                type="button"
                class="opt"
                role="radio"
                :class="{ on: pensionMode(index) === 'own' }"
                :aria-checked="pensionMode(index) === 'own'"
                @click="setOwnPension(index)"
              >
                <i aria-hidden="true" />
                <span><b>Eigener Betrag</b><span>Lohnausweis Ziff. 10.1</span></span>
                <strong v-if="pensionMode(index) !== 'own'">{{ rememberedText(index) }}</strong>
              </button>
              <div v-if="pensionMode(index) === 'own'" class="fl own">
                <label class="sr-only" :for="`sk-m-pk-${index}`"
                  >Beitrag an die Pensionskasse im Jahr{{ personSuffix(index) }}</label
                >
                <KarteAmount
                  :id="`sk-m-pk-${index}`"
                  :model-value="ownPension(index)"
                  :max="limits.pension"
                  placeholder="0"
                  @update:model-value="store.setPension(index, $event)"
                />
              </div>
              <button
                type="button"
                class="opt"
                role="radio"
                :class="{ on: pensionMode(index) === 'none' }"
                :aria-checked="pensionMode(index) === 'none'"
                @click="store.setPensionMode(index, 'none')"
              >
                <i aria-hidden="true" />
                <span><b>Keine Pensionskasse</b></span>
                <strong />
              </button>
            </div>
          </template>
        </template>

        <!-- pillar 3a with "Maximum" -->
        <template v-else-if="group.id === 's3a'">
          <p v-if="!earners.length" class="hint first">Kein Lohn, keine Säule 3a.</p>
          <div v-for="index in earners" :key="index" class="fl">
            <div class="lab">
              <label :for="`sk-m-3a-${index}`"
                >{{ earners.length > 1 ? `Person ${index + 1}` : 'Einzahlung' }}
                <em>im Jahr</em></label
              >
              <KarteInfo v-if="index === earners[0]" label="Erklärung: Säule 3a">
                Abziehbar bis zum gesetzlichen Maximum: mit Pensionskasse ein fester Betrag, ohne 20
                % vom Lohn. Was darüber liegt, zählt nicht.
              </KarteInfo>
            </div>
            <div class="rowf">
              <KarteAmount
                :id="`sk-m-3a-${index}`"
                :model-value="person(index).pillar3a"
                :max="limits.pillar3a"
                placeholder="0"
                :describedby="`sk-m-3a-hint-${index}`"
                @update:model-value="store.patchPerson(index, { pillar3a: $event })"
              />
              <button
                class="btn sm"
                type="button"
                :disabled="!pillarMax(index) || !store.resultCurrent.value"
                @click="setPillarMax(index)"
              >
                Max. {{ pillarMax(index) ? chf(pillarMax(index)) : '' }}
              </button>
            </div>
            <p v-if="pillarHint(index)" :id="`sk-m-3a-hint-${index}`" class="hint">
              {{ pillarHint(index) }}
            </p>
          </div>
        </template>

        <!-- commuting -->
        <template v-else-if="group.id === 'weg'">
          <p v-if="!earners.length" class="hint first">Kein Lohn, kein Arbeitsweg.</p>
          <div v-for="index in earners" :key="index" class="fl">
            <div class="lab">
              <label :for="`sk-m-weg-${index}`"
                >Fahrkosten{{ personSuffix(index) }} <em>im Jahr</em></label
              >
              <KarteInfo v-if="index === earners[0]" label="Erklärung: Fahrkosten">
                ÖV-Abo oder Kilometer mal Ansatz. Der Bund lässt höchstens CHF 3’300 zu, die Kantone
                teils mehr.
              </KarteInfo>
            </div>
            <KarteAmount
              :id="`sk-m-weg-${index}`"
              :model-value="person(index).travel"
              :max="limits.travel"
              placeholder="0"
              @update:model-value="store.patchPerson(index, { travel: $event })"
            />
          </div>
        </template>

        <!-- meals away from home: none is assumed, it depends on the workplace -->
        <template v-else-if="group.id === 'essen'">
          <p v-if="!earners.length" class="hint first">Kein Lohn, keine Verpflegung.</p>
          <div v-for="index in earners" :key="index" class="fl">
            <div class="lab">
              <span :id="`sk-m-essen-${index}`">Mittagessen auswärts{{ personSuffix(index) }}</span>
              <span v-if="person(index).meals === undefined" class="src est tag">Annahme</span>
              <KarteInfo v-if="index === earners[0]" label="Erklärung: Auswärtige Verpflegung">
                <p>
                  Abzug, wenn du über Mittag nicht nach Hause kannst: CHF 1’600 mit Kantine oder
                  Vergünstigung, CHF 3’200 ohne.
                </p>
                <p>
                  Das hängt vom Arbeitsort ab, nicht vom Lohn. Darum nehmen wir ohne deine Angabe
                  keinen Abzug an.
                </p>
              </KarteInfo>
            </div>
            <div class="seg sm" role="group" :aria-labelledby="`sk-m-essen-${index}`">
              <button
                v-for="option in meals"
                :key="option.value"
                type="button"
                :aria-pressed="(person(index).meals ?? 0) === option.value"
                @click="store.patchPerson(index, { meals: option.value })"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
        </template>

        <!-- insurance premiums: assumed until entered -->
        <template v-else-if="group.id === 'kk'">
          <div class="fl">
            <div class="lab">
              <span id="sk-m-kk-lab"
                >{{ married ? 'Prämien der Erwachsenen' : 'Prämien' }} <em>im Jahr</em></span
              >
              <KarteInfo label="Erklärung: Prämien">
                Krankenkasse, Unfall- und Lebensversicherung, nach Abzug der Prämienverbilligung.
                Annahme: CHF {{ chf(defaults.premiumAdult) }} je erwachsene Person. Jeder Kanton
                begrenzt den Abzug anders.
              </KarteInfo>
            </div>
            <div class="seg sm" role="group" aria-labelledby="sk-m-kk-lab">
              <button
                type="button"
                :aria-pressed="store.more.value.premiums === undefined"
                @click="store.setOwn('premiums', false)"
              >
                Annahme {{ chf(premiumEstimate) }}
              </button>
              <button
                type="button"
                :aria-pressed="store.more.value.premiums !== undefined"
                @click="setOwn('premiums', premiumEstimate, 'sk-m-kk')"
              >
                Eigener Betrag
              </button>
            </div>
            <KarteAmount
              v-if="store.more.value.premiums !== undefined"
              id="sk-m-kk"
              class="ownamt"
              :model-value="store.more.value.premiums"
              :max="limits.premiums"
              placeholder="0"
              aria-label="Prämien im Jahr"
              @update:model-value="store.setOwnAmount('premiums', $event)"
            />
          </div>
        </template>

        <!-- wealth; with an own home: the other net wealth, negative if the other debts are higher -->
        <template v-else-if="group.id === 'verm'">
          <div class="fl">
            <div class="lab">
              <label for="sk-m-verm">{{
                store.owner.value ? 'Übriges Reinvermögen' : 'Reinvermögen'
              }}</label>
              <KarteInfo
                :label="`Erklärung: ${store.owner.value ? 'Übriges Reinvermögen' : 'Reinvermögen'}`"
              >
                <template v-if="store.owner.value">
                  Vermögen minus Schulden, ohne Eigenheim und Hypothek, ohne Pensionskasse und Säule
                  3a. Sind die übrigen Schulden höher als das übrige Vermögen: mit Minus eintragen.
                </template>
                <template v-else
                  >Vermögen minus Schulden, ohne Pensionskasse und Säule 3a.</template
                >
              </KarteInfo>
            </div>
            <KarteAmount
              id="sk-m-verm"
              :model-value="wealthShown"
              :max="limits.wealth"
              :signed="store.owner.value"
              sign-label="Minus: Schulden höher als Vermögen"
              placeholder="0"
              :describedby="debtsWaiting ? 'sk-m-verm-hint' : undefined"
              @update:model-value="store.patchMore({ wealth: $event })"
            />
            <p v-if="debtsWaiting" id="sk-m-verm-hint" class="hint">Zählt mit dem Eigenmietwert.</p>
          </div>
        </template>

        <!-- own home: the values of the tax assessment, the same in every municipality -->
        <template v-else-if="group.id === 'eigentum'">
          <div class="swrow">
            <button
              id="sk-m-home"
              class="tog"
              type="button"
              role="switch"
              :aria-checked="store.owner.value"
              @click="store.setOwner(!store.owner.value)"
            >
              <i aria-hidden="true" />Eigenes Haus / eigene Wohnung
            </button>
            <KarteInfo label="Erklärung: Wohneigentum" title="Wohneigentum">
              <p>Die Werte stehen in deiner Steuerveranlagung.</p>
              <p>
                Wir rechnen in jeder Gemeinde mit denselben Werten. Jeder Kanton schätzt
                Eigenmietwert und Steuerwert aber anders: Der Vergleich stimmt im Groben, einzelne
                Beträge sind ungefähr.
              </p>
              <p>Gilt bis Steuerjahr 2028. Ab 2029 fällt der Eigenmietwert weg.</p>
            </KarteInfo>
          </div>
          <template v-if="store.owner.value">
            <div class="fl">
              <label for="sk-m-emw">Eigenmietwert <em>im Jahr</em></label>
              <KarteAmount
                id="sk-m-emw"
                :model-value="homeOf.rentalValue"
                :max="limits.rentalValue"
                placeholder="erforderlich"
                required
                @update:model-value="store.patchHome({ rentalValue: $event })"
              />
              <!-- amounts without the imputed rental value are not sent: said in words, and
                   the description of every waiting field -->
              <p v-if="waits.size" id="sk-m-home-waits" class="hint">
                Die übrigen Angaben zum Eigenheim zählen erst mit Eigenmietwert.
              </p>
            </div>
            <div class="fl">
              <label for="sk-m-hzins">Hypothekarzinsen <em>im Jahr</em></label>
              <KarteAmount
                id="sk-m-hzins"
                :model-value="homeOf.interest"
                :class="{ waits: waits.has('interest') }"
                :describedby="waitsId('interest')"
                :max="limits.interest"
                placeholder="0"
                @update:model-value="store.patchHome({ interest: $event })"
              />
            </div>
            <div class="fl2">
              <div class="fl">
                <label for="sk-m-hwert">Steuerwert</label>
                <KarteAmount
                  id="sk-m-hwert"
                  :model-value="homeOf.value"
                  :class="{ waits: waits.has('value') }"
                  :describedby="waitsId('value')"
                  :max="limits.homeValue"
                  placeholder="0"
                  @update:model-value="store.patchHome({ value: $event })"
                />
              </div>
              <div class="fl">
                <label for="sk-m-hypo">Hypothek</label>
                <KarteAmount
                  id="sk-m-hypo"
                  :model-value="homeOf.mortgage"
                  :class="{ waits: waits.has('mortgage') }"
                  :describedby="waitsId('mortgage')"
                  :max="limits.homeValue"
                  placeholder="0"
                  @update:model-value="store.patchHome({ mortgage: $event })"
                />
              </div>
            </div>
            <button
              class="pf-adv"
              type="button"
              :aria-expanded="homeMore"
              aria-controls="sk-m-home-more"
              @click="homeMoreSet = !homeMore"
            >
              <KarteIcon name="chevron" />Unterhalt, Baujahr, Bund
            </button>
            <div v-if="homeMore" id="sk-m-home-more">
              <div class="fl">
                <label for="sk-m-hunt">Unterhalt effektiv <em>im Jahr</em></label>
                <KarteAmount
                  id="sk-m-hunt"
                  :model-value="homeOf.maintenance"
                  :max="limits.maintenance"
                  placeholder="Pauschale"
                  estimated
                  :class="{ waits: waits.has('maintenance') }"
                  :describedby="
                    waits.has('maintenance') ? 'sk-m-hunt-hint sk-m-home-waits' : 'sk-m-hunt-hint'
                  "
                  @update:model-value="store.patchHome({ maintenance: $event })"
                />
                <p id="sk-m-hunt-hint" class="hint">Die Pauschale gilt, wo sie höher ist.</p>
              </div>
              <div class="fl2">
                <div class="fl">
                  <div class="lab">
                    <label for="sk-m-hbau">Baujahr</label>
                    <span v-if="homeOf.built === undefined" class="src est tag">Annahme</span>
                  </div>
                  <div
                    class="inp est"
                    :class="{ invalid: builtInvalid, waits: waits.has('built') }"
                  >
                    <input
                      id="sk-m-hbau"
                      type="text"
                      inputmode="numeric"
                      autocomplete="off"
                      maxlength="4"
                      :value="builtText"
                      :placeholder="builtAssumed"
                      :aria-invalid="builtInvalid || undefined"
                      :aria-describedby="waitsId('built')"
                      @input="onBuilt"
                      @blur="onBuiltBlur"
                    />
                  </div>
                </div>
                <div class="fl">
                  <label for="sk-m-emwb">Eigenmietwert Bund</label>
                  <KarteAmount
                    id="sk-m-emwb"
                    :model-value="homeOf.rentalValueBund"
                    :max="limits.rentalValue"
                    placeholder="wie Kanton"
                    estimated
                    :class="{ waits: waits.has('rentalValueBund') }"
                    :describedby="waitsId('rentalValueBund')"
                    @update:model-value="store.patchHome({ rentalValueBund: $event })"
                  />
                </div>
              </div>
            </div>
          </template>
        </template>

        <!-- further inputs -->
        <template v-else-if="group.id === 'beruf'">
          <p v-if="!earners.length" class="hint first">Kein Lohn, keine Berufskosten.</p>
          <div v-for="index in earners" :key="index" class="fl">
            <div class="lab">
              <label :for="`sk-m-beruf-${index}`"
                >Berufskosten{{ personSuffix(index) }} <em>im Jahr</em></label
              >
              <KarteInfo v-if="index === earners[0]" label="Erklärung: Berufskosten">
                Übrige Berufskosten ohne Arbeitsweg und Verpflegung. Zählt nur, wo sie höher sind
                als die Pauschale.
              </KarteInfo>
            </div>
            <KarteAmount
              :id="`sk-m-beruf-${index}`"
              :model-value="person(index).expenses"
              :max="limits.expenses"
              placeholder="0"
              @update:model-value="store.patchPerson(index, { expenses: $event })"
            />
          </div>
        </template>
        <template v-else-if="group.id === 'miete'">
          <div class="fl">
            <div class="lab">
              <span id="sk-m-miete-lab">Nettomiete <em>im Jahr</em></span>
              <KarteInfo label="Erklärung: Miete">
                Wirkt nur in Zug und in der Waadt: Dort gibt es einen Mietzinsabzug. Annahme: 25 %
                des Nettolohns.
              </KarteInfo>
            </div>
            <div class="seg sm" role="group" aria-labelledby="sk-m-miete-lab">
              <button
                type="button"
                :aria-pressed="store.more.value.rent === undefined"
                @click="store.setOwn('rent', false)"
              >
                Annahme 25 %
              </button>
              <button
                type="button"
                :aria-pressed="store.more.value.rent !== undefined"
                @click="setOwn('rent', undefined, 'sk-m-miete')"
              >
                Eigener Betrag
              </button>
            </div>
            <KarteAmount
              v-if="store.more.value.rent !== undefined"
              id="sk-m-miete"
              class="ownamt"
              :model-value="store.more.value.rent"
              :max="limits.rent"
              placeholder="0"
              aria-label="Nettomiete im Jahr"
              @update:model-value="store.setOwnAmount('rent', $event)"
            />
          </div>
        </template>
        <template v-else-if="group.id === 'kkkinder'">
          <div class="fl">
            <div class="lab">
              <span id="sk-m-kkk-lab">Prämien der Kinder <em>im Jahr</em></span>
              <KarteInfo label="Erklärung: Prämien der Kinder">
                Annahme: CHF {{ chf(defaults.premiumMinorChild) }} je Kind, ab 18 Jahren CHF
                {{ chf(defaults.premiumAdult) }}.
              </KarteInfo>
            </div>
            <div class="seg sm" role="group" aria-labelledby="sk-m-kkk-lab">
              <button
                type="button"
                :aria-pressed="store.more.value.premiumsKids === undefined"
                @click="store.setOwn('premiumsKids', false)"
              >
                Annahme {{ chf(premiumKidsEstimate) }}
              </button>
              <button
                type="button"
                :aria-pressed="store.more.value.premiumsKids !== undefined"
                @click="setOwn('premiumsKids', premiumKidsEstimate, 'sk-m-kkk')"
              >
                Eigener Betrag
              </button>
            </div>
            <KarteAmount
              v-if="store.more.value.premiumsKids !== undefined"
              id="sk-m-kkk"
              class="ownamt"
              :model-value="store.more.value.premiumsKids"
              :max="limits.premiums"
              placeholder="0"
              aria-label="Prämien der Kinder im Jahr"
              @update:model-value="store.setOwnAmount('premiumsKids', $event)"
            />
          </div>
        </template>
        <template v-else-if="group.id === 'uebrige'">
          <div class="fl">
            <div class="lab">
              <label for="sk-m-uebrige">Übrige Abzüge <em>im Jahr</em></label>
              <KarteInfo label="Erklärung: Übrige Abzüge">
                Spenden, Unterhaltsbeiträge, Krankheitskosten über dem Selbstbehalt. Wir ziehen den
                Betrag überall voll ab, ohne die Grenzen einzelner Kantone.
              </KarteInfo>
            </div>
            <KarteAmount
              id="sk-m-uebrige"
              :model-value="store.more.value.other"
              :max="limits.other"
              placeholder="0"
              @update:model-value="store.patchMore({ other: $event })"
            />
          </div>
        </template>
        <button
          v-if="isExtra(group.id)"
          class="pf-remove"
          type="button"
          @click="removeExtra(group.id)"
        >
          Angabe entfernen
        </button>
      </div>
    </div>

    <div class="pf-more" :class="{ open: adding }">
      <button type="button" :aria-expanded="adding" @click="adding = !adding">
        <KarteIcon name="plus" />Weitere Angabe
      </button>
      <KarteInfo label="Erklärung: Weitere Angaben">
        Noch nicht möglich: Renten statt Lohn, Erträge aus Wertschriften, Konkubinat.
      </KarteInfo>
      <div v-if="adding" class="addmenu">
        <button v-for="extra in available" :key="extra.id" type="button" @click="add(extra.id)">
          {{ extra.title }}<span>{{ extra.text }}</span>
        </button>
      </div>
    </div>
    <div class="pf-foot">
      <p>
        Quellensteuer (Ausweis B)?
        <KarteInfo label="Erklärung: Quellensteuer" title="Quellensteuer">
          <p>
            Mit Quellensteuer zieht der Arbeitgeber die Steuer nach einem kantonalen Tarif ab. Die
            Gemeinde zählt erst mit einer ordentlichen Veranlagung.
          </p>
          <p><NuxtLink to="/datenschutz#quellensteuer">Mehr dazu</NuxtLink></p>
        </KarteInfo>
      </p>
      <p>
        Im Browser gespeichert
        <KarteInfo label="Erklärung: Speicherung" title="Deine Angaben">
          <p>
            Deine Angaben bleiben in diesem Browser gespeichert (localStorage), damit sie nach dem
            Neuladen noch da sind. Sie verlassen dein Gerät nur für die Berechnung, ohne Bezug zu
            dir.
          </p>
          <p><NuxtLink to="/datenschutz#browser">Datenschutz</NuxtLink></p>
        </KarteInfo>
        <button type="button" class="pf-clear" @click="clear">
          {{ confirming ? 'Wirklich löschen?' : 'Angaben löschen' }}
        </button>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ExtraField, ProfileGroup } from '~/composables/useTaxMap';
import { taxMapDefaults, taxMapLimits } from '~/lib/taxes/taxMapInput';
import type { TaxMapConfession, TaxMapHomeInput } from '~/lib/taxes/taxMapInput';
import { chf } from '~/lib/steuerkarte/format';
import {
  builtYear as builtYearOf,
  CARE_BELOW_AGE,
  EDUCATION_FROM_AGE,
  waitingHomeFields
} from '~/lib/steuerkarte/more';
import { defaultBuildingAge } from '~/lib/taxes/ownHome';

/**
 * "Mehr Angaben": the household as an editable summary. Every row says what is assumed or
 * entered (the dot) and opens its fields; only what applies to the household is shown (person 2
 * for couples, children if there are any). Labels, units and controls say what a field is; what
 * needs a sentence is behind its info button.
 */
defineProps<{ sheet?: boolean }>();
const store = useTaxMapStore();
const root = ref<HTMLElement>();
const limits = taxMapLimits;
const defaults = taxMapDefaults;
const adding = ref(false);

const married = computed(() => store.relationship.value === 'm');
const person = (index: number) => store.more.value.persons?.[index] ?? {};
const ageOf = (index: number) => person(index).age ?? taxMapDefaults.age;
const confessionOf = (index: number) => person(index).confession ?? 'other';
/** What the server calculated per person (assumed pension fund, pillar 3a maximum) */
const facts = (index: number) => store.result.value?.persons?.[index];
const householdIncome = computed(() => store.income.value ?? 0);
const grossOf = (index: number) => store.personIncome(index);
/** Persons with a salary: only they have a pension fund, pillar 3a and professional expenses */
const earners = computed(() =>
  (married.value ? [0, 1] : [0]).filter((index) => grossOf(index) > 0)
);
const personSuffix = (index: number) => (earners.value.length > 1 ? ` Person ${index + 1}` : '');

const confessions: { value: TaxMapConfession; label: string; title: string }[] = [
  { value: 'other', label: 'keine', title: 'konfessionslos oder andere' },
  { value: 'protestant', label: 'ev.-ref.', title: 'evangelisch-reformiert' },
  { value: 'roman', label: 'röm.-kath.', title: 'römisch-katholisch' },
  { value: 'christ', label: 'christkath.', title: 'christkatholisch' }
];
const confessionText = (index: number) =>
  confessionOf(index) === 'other'
    ? 'konfessionslos'
    : confessions.find((option) => option.value === confessionOf(index))?.label;
const meals = [
  { value: 0, label: 'nein' },
  { value: 1600, label: 'mit Kantine 1’600' },
  { value: 3200, label: 'ohne 3’200' }
];

/* ───── children ───── */
const kids = computed(() =>
  Array.from({ length: store.children.value }, (_, index) => {
    const kid = store.more.value.kids?.[index] ?? {};
    const age = kid.age ?? taxMapDefaults.childAge;
    return {
      age,
      ageEntered: kid.age !== undefined,
      care: kid.care,
      education: kid.education ?? age >= 18
    };
  })
);

/* ───── pension fund ───── */
const pensionMode = (index: number) => {
  const pension = person(index).pension;
  return pension === 'none' ? 'none' : pension === undefined ? 'estimate' : 'own';
};
const ownPension = (index: number) => {
  const pension = person(index).pension;
  return typeof pension === 'number' ? pension : undefined;
};
/** The assumed amount is only known while it is the one calculated */
const estimateOf = (index: number) => {
  const fact = facts(index);
  return fact?.pensionSource === 'estimate' ? fact.pension : undefined;
};
const estimateText = (index: number) => {
  const estimate = estimateOf(index);
  if (estimate === undefined) return facts(index)?.noPensionReason ? 'keine' : '';
  return chf(estimate);
};
/** The amount typed before, kept while another option is chosen */
const rememberedText = (index: number) => {
  const amount = store.remembered.value[index === 0 ? 'pension0' : 'pension1'];
  return amount === undefined ? '' : chf(amount);
};
const focusField = async (id: string) => {
  await nextTick();
  const field = root.value?.querySelector<HTMLInputElement>(`#${id}`);
  field?.focus({ preventScroll: true });
  field?.select();
};
const setOwnPension = (index: number) => {
  if (pensionMode(index) !== 'own')
    store.setPensionMode(index, 'own', estimateOf(index) ?? facts(index)?.pension ?? 0);
  focusField(`sk-m-pk-${index}`);
};
/** "Eigener Betrag" of an amount that is assumed until entered: the amount typed before is back */
const setOwn = (
  key: 'premiums' | 'premiumsKids' | 'rent',
  fallback: number | undefined,
  id: string
) => {
  if (store.more.value[key] === undefined) store.setOwn(key, true, fallback);
  focusField(id);
};

/* ───── pillar 3a ───── */
const pillarMax = (index: number) => facts(index)?.pillar3aMax ?? 0;
/**
 * The maximum comes with the result: right after an input changed (pension fund, salary, age) it
 * is still the one of the input before. Only a maximum of the current input is taken over.
 */
const setPillarMax = (index: number) => {
  if (!store.resultCurrent.value || !pillarMax(index)) return;
  store.patchPerson(index, { pillar3a: pillarMax(index) });
};
/** Only what the user has to know right now: nothing deductible, or more than the maximum */
const pillarHint = (index: number) => {
  const max = pillarMax(index);
  if (!store.result.value) return '';
  if (!max) return 'Keine Einzahlung abziehbar.';
  return (person(index).pillar3a ?? 0) > max ? `Gerechnet mit dem Maximum ${chf(max)}.` : '';
};

/* ───── premiums ───── */
const adults = computed(() => (married.value ? 2 : 1));
const premiumEstimate = computed(() => adults.value * taxMapDefaults.premiumAdult);
const premiumKidsEstimate = computed(() =>
  kids.value.reduce(
    (sum, kid) =>
      sum + (kid.age < 18 ? taxMapDefaults.premiumMinorChild : taxMapDefaults.premiumAdult),
    0
  )
);

/* ───── own home ───── */
const homeOf = computed(() => store.more.value.home ?? {});
/**
 * Amounts of the home entered without its imputed rental value: no home is sent yet (fitHome),
 * they wait for it. Shown as waiting and described by the note below the imputed rental value
 * (assistive technology reads it with the field, the colour is not the only sign)
 */
const waits = computed(() => waitingHomeFields(store.more.value.home));
const waitsId = (field: keyof TaxMapHomeInput) =>
  waits.value.has(field) ? 'sk-m-home-waits' : undefined;
/** Other debts need a home: without one the field is empty (the amount is kept for the home) */
const wealthShown = computed(() => {
  const wealth = store.more.value.wealth;
  return !store.owner.value && (wealth ?? 0) < 0 ? undefined : wealth;
});
/** Other debts are entered, the home is not part of the calculation yet */
const debtsWaiting = computed(() => (wealthShown.value ?? 0) < 0 && !store.homeActive.value);
/** Maintenance, year of construction, federal value: closed until one is entered or asked for */
const homeMoreFields = ['sk-m-hunt', 'sk-m-hbau', 'sk-m-emwb'];
const homeMoreSet = ref<boolean>();
const homeMore = computed(
  () =>
    homeMoreSet.value ??
    (homeOf.value.maintenance !== undefined ||
      homeOf.value.built !== undefined ||
      homeOf.value.rentalValueBund !== undefined)
);
// open because one of its fields is filled in: it stays open when that field is emptied (it
// must not close under the cursor); without a home it starts closed again
watch(
  homeMore,
  (open) => {
    if (open && homeMoreSet.value === undefined) homeMoreSet.value = true;
  },
  { immediate: true }
);
watch(
  () => store.owner.value,
  (owner) => {
    if (!owner) homeMoreSet.value = undefined;
  }
);
/** Year of construction: four digits, not after the tax year; anything else is not entered */
const builtText = ref(homeOf.value.built === undefined ? '' : String(homeOf.value.built));
const builtAssumed = computed(() =>
  store.year.value === undefined ? 'Annahme' : String(store.year.value - defaultBuildingAge)
);
const builtYear = (text: string) =>
  /^\d{4}$/.test(text) ? builtYearOf(Number(text), store.year.value) : undefined;
const builtInvalid = computed(
  () => builtText.value.length === 4 && builtYear(builtText.value) === undefined
);
const onBuilt = (event: Event) => {
  const el = event.target as HTMLInputElement;
  const digits = el.value.replace(/\D/g, '').slice(0, 4);
  el.value = digits;
  builtText.value = digits;
  store.patchHome({ built: builtYear(digits) });
};
const onBuiltBlur = () => {
  builtText.value = homeOf.value.built === undefined ? '' : String(homeOf.value.built);
};
// a year set from outside (reset, the switch, another tab) replaces the text; typing does not
watch(
  () => homeOf.value.built,
  (built) => {
    if (built !== builtYear(builtText.value))
      builtText.value = built === undefined ? '' : `${built}`;
  }
);

/* ───── groups ───── */
interface Group {
  id: ProfileGroup;
  title: string;
  summary: string;
  /** entered, assumed or nothing */
  state: 'in' | 'est' | 'none';
  /** Does not apply right now (the rent of an owner): shown, not editable */
  off?: boolean;
}
const isOpen = (group: Group) => group.id === store.profileGroup.value && !group.off;
const amounts = (values: (number | undefined)[]) =>
  values
    .map((value, index) => ({ value: value ?? 0, index }))
    .filter(({ value }) => value > 0)
    .map(({ value, index }) =>
      earners.value.length > 1 ? `P${index + 1} CHF ${chf(value)}` : `CHF ${chf(value)}`
    )
    .join(' · ');
const perEarner = (value: (index: number) => number | undefined) =>
  amounts(
    (married.value ? [0, 1] : [0]).map((index) =>
      earners.value.includes(index) ? value(index) : 0
    )
  );

const extras: { id: ExtraField; title: string; text: string; show: () => boolean }[] = [
  { id: 'eigentum', title: 'Wohneigentum', text: 'Eigenmietwert, Hypothek', show: () => true },
  { id: 'beruf', title: 'Tatsächliche Berufskosten', text: 'statt Pauschale', show: () => true },
  { id: 'miete', title: 'Miete', text: 'nur Zug und Waadt', show: () => true },
  {
    id: 'kkkinder',
    title: 'Prämien der Kinder',
    text: 'statt Annahme',
    show: () => store.children.value > 0
  },
  { id: 'uebrige', title: 'Übrige Abzüge', text: 'Spenden, Unterhalt, Krankheit', show: () => true }
];
const isExtra = (id: ProfileGroup) => extras.some((extra) => extra.id === id);
const available = computed(() =>
  extras.filter(
    (extra) =>
      extra.show() &&
      !store.extraFields.value.includes(extra.id) &&
      // an owner pays no rent
      !(extra.id === 'miete' && store.homeActive.value)
  )
);

const personGroup = (index: number): Group => {
  const touched = person(index).age !== undefined || person(index).confession !== undefined;
  const gross = grossOf(index);
  return {
    id: index === 0 ? 'p1' : 'p2',
    title: married.value ? `Person ${index + 1}` : 'Du',
    summary: `${gross > 0 ? `CHF ${chf(gross)}` : 'kein Lohn'} · ${ageOf(index)} Jahre · ${confessionText(index)}`,
    state: touched || (index === 1 && gross > 0) ? 'in' : 'est'
  };
};

const groups = computed<Group[]>(() => {
  const more = store.more.value;
  const list: Group[] = [personGroup(0)];
  if (married.value) list.push(personGroup(1));

  if (store.children.value > 0) {
    const ages = kids.value.map((kid) => kid.age);
    const care = kids.value.reduce(
      (sum, kid) => sum + (kid.age < CARE_BELOW_AGE ? (kid.care ?? 0) : 0),
      0
    );
    const touched = (store.moreFitted.value.kids?.length ?? 0) > 0;
    const years =
      ages.length === 1
        ? `${ages[0]} Jahre`
        : `${ages.slice(0, -1).join(', ')} und ${ages[ages.length - 1]} Jahre`;
    list.push({
      id: 'kinder',
      title: store.children.value === 1 ? 'Kind' : 'Kinder',
      summary: `${years}${care ? ` · Betreuung CHF ${chf(care)}` : ''}`,
      state: touched ? 'in' : 'est'
    });
  }

  const pension = earners.value.map((index) => {
    const mode = pensionMode(index);
    const prefix = earners.value.length > 1 ? `P${index + 1} ` : '';
    if (mode === 'none') return `${prefix}keine`;
    if (mode === 'own') return `${prefix}CHF ${chf(ownPension(index) ?? 0)}`;
    const estimate = estimateOf(index);
    const reason = facts(index)?.noPensionReason;
    if (reason === 'referenceAge') return `${prefix}keine (Annahme nach dem Pensionsalter)`;
    if (reason === 'threshold') return `${prefix}keine (Lohn unter der Schwelle)`;
    return `${prefix}${estimate === undefined ? 'Schätzung' : `CHF ${chf(estimate)}`}`;
  });
  list.push({
    id: 'pk',
    title: 'Pensionskasse',
    summary: pension.join(' · ') || 'kein Lohn',
    state: earners.value.some((index) => pensionMode(index) !== 'estimate')
      ? 'in'
      : earners.value.length
        ? 'est'
        : 'none'
  });

  const pillar = perEarner((index) => person(index).pillar3a);
  list.push({
    id: 's3a',
    title: 'Säule 3a',
    summary: pillar || 'keine Einzahlung',
    state: pillar ? 'in' : 'none'
  });
  const travel = perEarner((index) => person(index).travel);
  list.push({
    id: 'weg',
    title: 'Arbeitsweg',
    summary: travel || 'keine Fahrkosten',
    state: travel ? 'in' : 'none'
  });
  // no meal deduction is an assumption until the user says so: it depends on the workplace
  const mealsText = perEarner((index) => person(index).meals);
  const mealsTouched = earners.value.some((index) => person(index).meals !== undefined);
  list.push({
    id: 'essen',
    title: 'Auswärtige Verpflegung',
    summary: mealsText || 'keine',
    state: !earners.value.length ? 'none' : mealsTouched ? 'in' : 'est'
  });
  list.push({
    id: 'kk',
    title: 'Krankenkasse und Versicherungen',
    summary: `CHF ${chf(more.premiums ?? premiumEstimate.value)}`,
    state: more.premiums === undefined ? 'est' : 'in'
  });
  const wealth = wealthShown.value;
  list.push({
    id: 'verm',
    title: store.owner.value ? 'Übriges Vermögen' : 'Vermögen',
    summary: wealth ? `CHF ${chf(wealth)}` : 'keines',
    state: wealth ? 'in' : 'none'
  });

  for (const extra of extras) {
    if (!store.extraFields.value.includes(extra.id) || !extra.show()) continue;
    let summary = '';
    let state: Group['state'] = 'none';
    if (extra.id === 'eigentum') {
      const home = more.home;
      const active = store.homeActive.value;
      list.push({
        id: extra.id,
        title: extra.title,
        summary: !home
          ? 'nein'
          : active
            ? `Eigenmietwert CHF ${chf(home.rentalValue ?? 0)}`
            : 'Eigenmietwert fehlt',
        state: active ? 'in' : 'none'
      });
      continue;
    }
    if (extra.id === 'miete' && store.homeActive.value) {
      list.push({
        id: extra.id,
        title: extra.title,
        summary: 'entfällt mit Wohneigentum',
        state: 'none',
        off: true
      });
      continue;
    }
    if (extra.id === 'beruf') summary = perEarner((index) => person(index).expenses);
    else if (extra.id === 'uebrige') summary = more.other ? `CHF ${chf(more.other)}` : '';
    else if (extra.id === 'miete') {
      summary = more.rent === undefined ? '25 % vom Nettolohn' : `CHF ${chf(more.rent)}`;
      state = more.rent === undefined ? 'est' : 'in';
    } else {
      summary = `CHF ${chf(more.premiumsKids ?? premiumKidsEstimate.value)}`;
      state = more.premiumsKids === undefined ? 'est' : 'in';
    }
    if (extra.id === 'beruf' || extra.id === 'uebrige') state = summary ? 'in' : 'none';
    list.push({ id: extra.id, title: extra.title, summary: summary || 'nichts', state });
  }
  return list;
});

const adjustedText = computed(() =>
  store.adjusted.value === 1 ? '1 Angabe angepasst' : `${store.adjusted.value} Angaben angepasst`
);
/** Something was entered in "Mehr Angaben" (also a value that equals the assumption) */
const entered = computed(
  () =>
    store.adjusted.value > 0 ||
    Object.keys(store.moreFitted.value).length > 0 ||
    Object.keys(store.remembered.value).length > 0 ||
    store.owner.value ||
    store.homeKept.value !== undefined
);

const toggle = (id: ProfileGroup) => {
  store.profileGroup.value = store.profileGroup.value === id ? null : id;
};
const add = (id: ExtraField) => {
  adding.value = false;
  store.editGroup(id);
};
const removeExtra = (id: ProfileGroup) => {
  if (id === 'eigentum') store.removeHome();
  else if (id === 'beruf')
    [0, 1].forEach((index) => person(index).expenses && store.patchPerson(index, { expenses: 0 }));
  else if (id === 'miete') store.patchMore({ rent: undefined });
  else if (id === 'kkkinder') store.patchMore({ premiumsKids: undefined });
  else if (id === 'uebrige') store.patchMore({ other: 0 });
  store.extraFields.value = store.extraFields.value.filter((extra) => extra !== id);
  store.profileGroup.value = null;
};

/* "Angaben löschen": asks once, then everything is gone (also from the browser) */
const confirming = ref(false);
let confirmTimer: ReturnType<typeof setTimeout> | undefined;
const clear = () => {
  clearTimeout(confirmTimer);
  if (!confirming.value) {
    confirming.value = true;
    confirmTimer = setTimeout(() => (confirming.value = false), 4000);
    return;
  }
  confirming.value = false;
  store.clearAll();
};
onBeforeUnmount(() => clearTimeout(confirmTimer));

// a badge of the calculation opens its group: bring it into view and focus the field it names,
// else the amount of the group, else the chosen option
watch(store.focusProfileRequest, async (request) => {
  if (request.id && homeMoreFields.includes(request.id)) homeMoreSet.value = true;
  await nextTick();
  const group = store.profileGroup.value;
  const el = group && root.value?.querySelector<HTMLElement>(`#sk-grp-${group}`);
  if (!el) return;
  el.scrollIntoView({ block: 'nearest', behavior: store.reducedMotion.value ? 'auto' : 'smooth' });
  const target =
    (request.id ? el.querySelector<HTMLElement>(`#${request.id}`) : null) ??
    el.querySelector<HTMLElement>(
      '.body input[type="text"], .body [aria-checked="true"], .body [aria-pressed="true"]'
    ) ??
    el.querySelector<HTMLElement>('.body button');
  target?.focus({ preventScroll: true });
  if (target instanceof HTMLInputElement) target.select();
});
</script>
