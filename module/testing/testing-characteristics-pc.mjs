import { HeroSystem6eItem } from "../item/item.mjs";
import { getAndSetGameSetting } from "../settings/settings-helpers.mjs";
import { ENCUMBERED_STATUS_IDS } from "../utility/encumbrance.mjs";
import { freezeDeep } from "../utility/freeze-helpers.mjs";
import { formatLiftKg } from "../utility/units.mjs";
import { createCharacteristicAssertions, getCharacteristicMaxFromActor } from "./characteristic-assertions.mjs";
import { createQuenchActor, deleteQuenchActor, setQuenchTimeout, waitUntil } from "./quench-helper.mjs";

const PC_5E_SUPERHERO_SIMPLE_XML = `
                        <?xml version="1.0" encoding="UTF-16"?>
                        <CHARACTER version="6.0" TEMPLATE="builtIn.Superheroic.hdt">
                        <BASIC_CONFIGURATION BASE_POINTS="200" DISAD_POINTS="150" EXPERIENCE="0" RULES="Default" />
                        <CHARACTER_INFO CHARACTER_NAME="5e superhero simple" ALTERNATE_IDENTITIES="" PLAYER_NAME="" HEIGHT="78.74015748031496" WEIGHT="220.46224760379584" HAIR_COLOR="Brown" EYE_COLOR="Brown" CAMPAIGN_NAME="" GENRE="" GM="">
                            <BACKGROUND />
                            <PERSONALITY />
                            <QUOTE />
                            <TACTICS />
                            <CAMPAIGN_USE />
                            <APPEARANCE />
                            <NOTES1 />
                            <NOTES2 />
                            <NOTES3 />
                            <NOTES4 />
                            <NOTES5 />
                        </CHARACTER_INFO>
                        <CHARACTERISTICS>
                            <STR XMLID="STR" ID="1683328673465" BASECOST="0.0" LEVELS="1" ALIAS="STR" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STR>
                            <DEX XMLID="DEX" ID="1683328012642" BASECOST="0.0" LEVELS="2" ALIAS="DEX" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </DEX>
                            <CON XMLID="CON" ID="1683331008620" BASECOST="0.0" LEVELS="3" ALIAS="CON" POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </CON>
                            <BODY XMLID="BODY" ID="1683328674200" BASECOST="0.0" LEVELS="4" ALIAS="BODY" POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </BODY>
                            <INT XMLID="INT" ID="1683331009492" BASECOST="0.0" LEVELS="5" ALIAS="INT" POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </INT>
                            <EGO XMLID="EGO" ID="1683331009412" BASECOST="0.0" LEVELS="6" ALIAS="EGO" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </EGO>
                            <PRE XMLID="PRE" ID="1683331008889" BASECOST="0.0" LEVELS="7" ALIAS="PRE" POSITION="7" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PRE>
                            <COM XMLID="COM" ID="1683331009574" BASECOST="0.0" LEVELS="8" ALIAS="COM" POSITION="8" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </COM>
                            <PD XMLID="PD" ID="1683331009505" BASECOST="0.0" LEVELS="0" ALIAS="PD" POSITION="9" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PD>
                            <ED XMLID="ED" ID="1683331009320" BASECOST="0.0" LEVELS="0" ALIAS="ED" POSITION="10" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </ED>
                            <SPD XMLID="SPD" ID="1683328013371" BASECOST="0.0" LEVELS="2" ALIAS="SPD" POSITION="11" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SPD>
                            <REC XMLID="REC" ID="1683331009019" BASECOST="0.0" LEVELS="0" ALIAS="REC" POSITION="12" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </REC>
                            <END XMLID="END" ID="1683331008978" BASECOST="0.0" LEVELS="0" ALIAS="END" POSITION="13" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </END>
                            <STUN XMLID="STUN" ID="1683331009203" BASECOST="0.0" LEVELS="0" ALIAS="STUN" POSITION="14" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STUN>
                            <RUNNING XMLID="RUNNING" ID="1683328673592" BASECOST="0.0" LEVELS="21" ALIAS="Running" POSITION="15" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </RUNNING>
                            <SWIMMING XMLID="SWIMMING" ID="1683328673922" BASECOST="0.0" LEVELS="26" ALIAS="Swimming" POSITION="16" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SWIMMING>
                            <LEAPING XMLID="LEAPING" ID="1683328674010" BASECOST="0.0" LEVELS="27" ALIAS="Leaping" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </LEAPING>
                        </CHARACTERISTICS>
                        <SKILLS />
                        <PERKS />
                        <TALENTS />
                        <MARTIALARTS />
                        <POWERS />
                        <DISADVANTAGES />
                        <EQUIPMENT />
                        </CHARACTER>
                    `;

const PC_5E_SUPERHERO_BUYBACK_XML = `
                        <?xml version="1.0" encoding="UTF-16"?>
                        <CHARACTER version="6.0" TEMPLATE="builtIn.Superheroic.hdt">
                        <BASIC_CONFIGURATION BASE_POINTS="200" DISAD_POINTS="150" EXPERIENCE="0" RULES="Default" />
                        <CHARACTER_INFO CHARACTER_NAME="5e superhero" ALTERNATE_IDENTITIES="" PLAYER_NAME="" HEIGHT="78.74015748031496" WEIGHT="220.46224760379584" HAIR_COLOR="Brown" EYE_COLOR="Brown" CAMPAIGN_NAME="" GENRE="" GM="">
                            <BACKGROUND />
                            <PERSONALITY />
                            <QUOTE />
                            <TACTICS />
                            <CAMPAIGN_USE />
                            <APPEARANCE />
                            <NOTES1 />
                            <NOTES2 />
                            <NOTES3 />
                            <NOTES4 />
                            <NOTES5 />
                        </CHARACTER_INFO>
                        <CHARACTERISTICS>
                            <STR XMLID="STR" ID="1683328673465" BASECOST="0.0" LEVELS="-5" ALIAS="STR" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STR>
                            <DEX XMLID="DEX" ID="1683328012642" BASECOST="0.0" LEVELS="-5" ALIAS="DEX" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </DEX>
                            <CON XMLID="CON" ID="1683331008620" BASECOST="0.0" LEVELS="-5" ALIAS="CON" POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </CON>
                            <BODY XMLID="BODY" ID="1683328674200" BASECOST="0.0" LEVELS="-5" ALIAS="BODY" POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </BODY>
                            <INT XMLID="INT" ID="1683331009492" BASECOST="0.0" LEVELS="-5" ALIAS="INT" POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </INT>
                            <EGO XMLID="EGO" ID="1683331009412" BASECOST="0.0" LEVELS="-5" ALIAS="EGO" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </EGO>
                            <PRE XMLID="PRE" ID="1683331008889" BASECOST="0.0" LEVELS="-5" ALIAS="PRE" POSITION="7" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PRE>
                            <COM XMLID="COM" ID="1683331009574" BASECOST="0.0" LEVELS="-5" ALIAS="COM" POSITION="8" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </COM>
                            <PD XMLID="PD" ID="1683331009505" BASECOST="0.0" LEVELS="0" ALIAS="PD" POSITION="9" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PD>
                            <ED XMLID="ED" ID="1683331009320" BASECOST="0.0" LEVELS="-1" ALIAS="ED" POSITION="10" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </ED>
                            <SPD XMLID="SPD" ID="1683328013371" BASECOST="0.0" LEVELS="0" ALIAS="SPD" POSITION="11" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SPD>
                            <REC XMLID="REC" ID="1683331009019" BASECOST="0.0" LEVELS="0" ALIAS="REC" POSITION="12" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </REC>
                            <END XMLID="END" ID="1683331008978" BASECOST="0.0" LEVELS="0" ALIAS="END" POSITION="13" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </END>
                            <STUN XMLID="STUN" ID="1683331009203" BASECOST="0.0" LEVELS="0" ALIAS="STUN" POSITION="14" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STUN>
                            <RUNNING XMLID="RUNNING" ID="1683328673592" BASECOST="0.0" LEVELS="0" ALIAS="Running" POSITION="15" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </RUNNING>
                            <SWIMMING XMLID="SWIMMING" ID="1683328673922" BASECOST="0.0" LEVELS="0" ALIAS="Swimming" POSITION="16" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SWIMMING>
                            <LEAPING XMLID="LEAPING" ID="1683328674010" BASECOST="0.0" LEVELS="0" ALIAS="Leaping" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </LEAPING>
                        </CHARACTERISTICS>
                        <SKILLS />
                        <PERKS />
                        <TALENTS />
                        <MARTIALARTS />
                        <POWERS />
                        <DISADVANTAGES />
                        <EQUIPMENT />
                        </CHARACTER>
                    `;

const PC_5E_MINUS_10_COM_XML = `
                        <?xml version="1.0" encoding="UTF-16"?>
                        <CHARACTER version="6.0" TEMPLATE="builtIn.Normal.hdt">
                        <BASIC_CONFIGURATION BASE_POINTS="100" DISAD_POINTS="40" EXPERIENCE="0" RULES="Default" />
                        <CHARACTER_INFO CHARACTER_NAME="Demon" ALTERNATE_IDENTITIES="Minor Gluttony Demon" PLAYER_NAME="" HEIGHT="78.74015748031496" WEIGHT="220.4622476037958" HAIR_COLOR="Brown" EYE_COLOR="Brown" CAMPAIGN_NAME="" GENRE="" GM="">
                            <BACKGROUND />
                            <PERSONALITY>Eat</PERSONALITY>
                            <QUOTE />
                            <TACTICS />
                            <CAMPAIGN_USE />
                            <APPEARANCE />
                            <NOTES1 />
                            <NOTES2 />
                            <NOTES3 />
                            <NOTES4 />
                            <NOTES5 />
                        </CHARACTER_INFO>
                        <CHARACTERISTICS>
                            <STR XMLID="STR" ID="1761270254938" BASECOST="0.0" LEVELS="10" ALIAS="STR" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STR>
                            <DEX XMLID="DEX" ID="1761270254623" BASECOST="0.0" LEVELS="2" ALIAS="DEX" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </DEX>
                            <CON XMLID="CON" ID="1761270254608" BASECOST="0.0" LEVELS="10" ALIAS="CON" POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </CON>
                            <BODY XMLID="BODY" ID="1761270254723" BASECOST="0.0" LEVELS="4" ALIAS="BODY" POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </BODY>
                            <INT XMLID="INT" ID="1761270254461" BASECOST="0.0" LEVELS="-2" ALIAS="INT" POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </INT>
                            <EGO XMLID="EGO" ID="1761270255394" BASECOST="0.0" LEVELS="3" ALIAS="EGO" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </EGO>
                            <PRE XMLID="PRE" ID="1761270255027" BASECOST="0.0" LEVELS="8" ALIAS="PRE" POSITION="7" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PRE>
                            <COM XMLID="COM" ID="1761270254639" BASECOST="0.0" LEVELS="-20" ALIAS="COM" POSITION="8" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </COM>
                            <PD XMLID="PD" ID="1761270254491" BASECOST="0.0" LEVELS="4" ALIAS="PD" POSITION="9" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PD>
                            <ED XMLID="ED" ID="1761270254624" BASECOST="0.0" LEVELS="4" ALIAS="ED" POSITION="10" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </ED>
                            <SPD XMLID="SPD" ID="1761270255411" BASECOST="0.0" LEVELS="0" ALIAS="SPD" POSITION="11" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SPD>
                            <REC XMLID="REC" ID="1761270254879" BASECOST="0.0" LEVELS="2" ALIAS="REC" POSITION="12" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </REC>
                            <END XMLID="END" ID="1761270255229" BASECOST="0.0" LEVELS="0" ALIAS="END" POSITION="13" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </END>
                            <STUN XMLID="STUN" ID="1761270255222" BASECOST="0.0" LEVELS="2" ALIAS="STUN" POSITION="14" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STUN>
                            <RUNNING XMLID="RUNNING" ID="1761270255315" BASECOST="0.0" LEVELS="1" ALIAS="Running" POSITION="15" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </RUNNING>
                            <SWIMMING XMLID="SWIMMING" ID="1761270254726" BASECOST="0.0" LEVELS="0" ALIAS="Swimming" POSITION="16" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SWIMMING>
                            <LEAPING XMLID="LEAPING" ID="1761270255321" BASECOST="0.0" LEVELS="0" ALIAS="Leaping" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </LEAPING>
                        </CHARACTERISTICS>
                        <SKILLS>
                        </SKILLS>
                        <PERKS />
                        <TALENTS />
                        <MARTIALARTS />
                        <POWERS>
                        </POWERS>
                        <DISADVANTAGES />
                        <EQUIPMENT />
                        </CHARACTER>
                    `;

const PC_5E_MINUS_30_COM_XML = `
                        <?xml version="1.0" encoding="UTF-16"?>
                        <CHARACTER version="6.0" TEMPLATE="builtIn.Normal.hdt">
                        <BASIC_CONFIGURATION BASE_POINTS="100" DISAD_POINTS="40" EXPERIENCE="0" RULES="Default" />
                        <CHARACTER_INFO CHARACTER_NAME="Demon" ALTERNATE_IDENTITIES="Minor Gluttony Demon" PLAYER_NAME="" HEIGHT="78.74015748031496" WEIGHT="220.4622476037958" HAIR_COLOR="Brown" EYE_COLOR="Brown" CAMPAIGN_NAME="" GENRE="" GM="">
                            <BACKGROUND />
                            <PERSONALITY>Eat</PERSONALITY>
                            <QUOTE />
                            <TACTICS />
                            <CAMPAIGN_USE />
                            <APPEARANCE />
                            <NOTES1 />
                            <NOTES2 />
                            <NOTES3 />
                            <NOTES4 />
                            <NOTES5 />
                        </CHARACTER_INFO>
                        <CHARACTERISTICS>
                            <STR XMLID="STR" ID="1761270254938" BASECOST="0.0" LEVELS="10" ALIAS="STR" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STR>
                            <DEX XMLID="DEX" ID="1761270254623" BASECOST="0.0" LEVELS="2" ALIAS="DEX" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </DEX>
                            <CON XMLID="CON" ID="1761270254608" BASECOST="0.0" LEVELS="10" ALIAS="CON" POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </CON>
                            <BODY XMLID="BODY" ID="1761270254723" BASECOST="0.0" LEVELS="4" ALIAS="BODY" POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </BODY>
                            <INT XMLID="INT" ID="1761270254461" BASECOST="0.0" LEVELS="-2" ALIAS="INT" POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </INT>
                            <EGO XMLID="EGO" ID="1761270255394" BASECOST="0.0" LEVELS="3" ALIAS="EGO" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </EGO>
                            <PRE XMLID="PRE" ID="1761270255027" BASECOST="0.0" LEVELS="8" ALIAS="PRE" POSITION="7" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PRE>
                            <COM XMLID="COM" ID="1761270254639" BASECOST="0.0" LEVELS="-40" ALIAS="COM" POSITION="8" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </COM>
                            <PD XMLID="PD" ID="1761270254491" BASECOST="0.0" LEVELS="4" ALIAS="PD" POSITION="9" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PD>
                            <ED XMLID="ED" ID="1761270254624" BASECOST="0.0" LEVELS="4" ALIAS="ED" POSITION="10" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </ED>
                            <SPD XMLID="SPD" ID="1761270255411" BASECOST="0.0" LEVELS="0" ALIAS="SPD" POSITION="11" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SPD>
                            <REC XMLID="REC" ID="1761270254879" BASECOST="0.0" LEVELS="2" ALIAS="REC" POSITION="12" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </REC>
                            <END XMLID="END" ID="1761270255229" BASECOST="0.0" LEVELS="0" ALIAS="END" POSITION="13" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </END>
                            <STUN XMLID="STUN" ID="1761270255222" BASECOST="0.0" LEVELS="2" ALIAS="STUN" POSITION="14" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STUN>
                            <RUNNING XMLID="RUNNING" ID="1761270255315" BASECOST="0.0" LEVELS="1" ALIAS="Running" POSITION="15" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </RUNNING>
                            <SWIMMING XMLID="SWIMMING" ID="1761270254726" BASECOST="0.0" LEVELS="0" ALIAS="Swimming" POSITION="16" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SWIMMING>
                            <LEAPING XMLID="LEAPING" ID="1761270255321" BASECOST="0.0" LEVELS="0" ALIAS="Leaping" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </LEAPING>
                        </CHARACTERISTICS>
                        <SKILLS>
                        </SKILLS>
                        <PERKS />
                        <TALENTS />
                        <MARTIALARTS />
                        <POWERS>
                        </POWERS>
                        <DISADVANTAGES />
                        <EQUIPMENT />
                        </CHARACTER>
                    `;

const PC_6E_AUTOMATON_BODY_DAMAGE_REMOVES_ABILITY_XML = `
                        <?xml version="1.0" encoding="UTF-16"?>
                        <CHARACTER version="6.0" TEMPLATE="builtIn.Superheroic6E.hdt">
                            <BASIC_CONFIGURATION BASE_POINTS="200" DISAD_POINTS="150" EXPERIENCE="0" RULES="Default" />
                            <CHARACTER_INFO CHARACTER_NAME="" ALTERNATE_IDENTITIES="" PLAYER_NAME="" HEIGHT="78.74015748031496" WEIGHT="220.4622476037958" HAIR_COLOR="Brown" EYE_COLOR="Brown" CAMPAIGN_NAME="" GENRE="" GM="">
                                <BACKGROUND />
                                <PERSONALITY />
                                <QUOTE />
                                <TACTICS />
                                <CAMPAIGN_USE />
                                <APPEARANCE />
                                <NOTES1 />
                                <NOTES2 />
                                <NOTES3 />
                                <NOTES4 />
                                <NOTES5 />
                            </CHARACTER_INFO>
                            <CHARACTERISTICS>
                                <STR XMLID="STR" ID="1766428236220" BASECOST="0.0" LEVELS="0" ALIAS="STR" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </STR>
                                <DEX XMLID="DEX" ID="1766428236472" BASECOST="0.0" LEVELS="0" ALIAS="DEX" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </DEX>
                                <CON XMLID="CON" ID="1766428236179" BASECOST="0.0" LEVELS="0" ALIAS="CON" POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </CON>
                                <INT XMLID="INT" ID="1766428236607" BASECOST="0.0" LEVELS="0" ALIAS="INT" POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </INT>
                                <EGO XMLID="EGO" ID="1766428236609" BASECOST="0.0" LEVELS="0" ALIAS="EGO" POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </EGO>
                                <PRE XMLID="PRE" ID="1766428236406" BASECOST="0.0" LEVELS="0" ALIAS="PRE" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </PRE>
                                <OCV XMLID="OCV" ID="1766428236422" BASECOST="0.0" LEVELS="0" ALIAS="OCV" POSITION="7" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </OCV>
                                <DCV XMLID="DCV" ID="1766428236218" BASECOST="0.0" LEVELS="0" ALIAS="DCV" POSITION="8" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </DCV>
                                <OMCV XMLID="OMCV" ID="1766428236421" BASECOST="0.0" LEVELS="0" ALIAS="OMCV" POSITION="9" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </OMCV>
                                <DMCV XMLID="DMCV" ID="1766428235875" BASECOST="0.0" LEVELS="0" ALIAS="DMCV" POSITION="10" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </DMCV>
                                <SPD XMLID="SPD" ID="1766428235936" BASECOST="0.0" LEVELS="0" ALIAS="SPD" POSITION="11" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </SPD>
                                <PD XMLID="PD" ID="1766428236309" BASECOST="0.0" LEVELS="0" ALIAS="PD" POSITION="12" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </PD>
                                <ED XMLID="ED" ID="1766428236193" BASECOST="0.0" LEVELS="0" ALIAS="ED" POSITION="13" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </ED>
                                <REC XMLID="REC" ID="1766428236280" BASECOST="0.0" LEVELS="0" ALIAS="REC" POSITION="14" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </REC>
                                <END XMLID="END" ID="1766428236778" BASECOST="0.0" LEVELS="0" ALIAS="END" POSITION="15" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </END>
                                <BODY XMLID="BODY" ID="1766428236144" BASECOST="0.0" LEVELS="0" ALIAS="BODY" POSITION="16" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </BODY>
                                <STUN XMLID="STUN" ID="1766428236357" BASECOST="0.0" LEVELS="0" ALIAS="STUN" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </STUN>
                                <RUNNING XMLID="RUNNING" ID="1766428236655" BASECOST="0.0" LEVELS="0" ALIAS="Running" POSITION="18" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </RUNNING>
                                <SWIMMING XMLID="SWIMMING" ID="1766428236058" BASECOST="0.0" LEVELS="0" ALIAS="Swimming" POSITION="19" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </SWIMMING>
                                <LEAPING XMLID="LEAPING" ID="1766428236774" BASECOST="0.0" LEVELS="0" ALIAS="Leaping" POSITION="20" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </LEAPING>
                            </CHARACTERISTICS>
                            <SKILLS />
                            <PERKS />
                            <TALENTS />
                            <MARTIALARTS />
                            <POWERS>
                                <POWER XMLID="AUTOMATON" ID="1766428244000" BASECOST="45.0" LEVELS="0" ALIAS="Automaton" POSITION="0" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" OPTION="NOSTUN1" OPTIONID="NOSTUN1" OPTION_ALIAS="Takes No STUN (loses abilities when takes BODY)" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes">
                                <NOTES />
                                </POWER>
                            </POWERS>
                            <DISADVANTAGES />
                            <EQUIPMENT />
                        </CHARACTER>
                    `;

const PC_5E_ZERO_POINT_XML = `
                        <?xml version="1.0" encoding="UTF-16"?>
                        <CHARACTER version="6.0" TEMPLATE="builtIn.Normal.hdt">
                          <BASIC_CONFIGURATION BASE_POINTS="200" DISAD_POINTS="150" EXPERIENCE="0" RULES="Default" />
                          <CHARACTER_INFO CHARACTER_NAME="TEST 5e PC 0 Points" ALTERNATE_IDENTITIES="" PLAYER_NAME="" HEIGHT="78.74015748031496" WEIGHT="220.4622476037958" HAIR_COLOR="Brown" EYE_COLOR="Brown" CAMPAIGN_NAME="" GENRE="" GM="">
                            <BACKGROUND />
                            <PERSONALITY />
                            <QUOTE />
                            <TACTICS />
                            <CAMPAIGN_USE />
                            <APPEARANCE />
                            <NOTES1 />
                            <NOTES2 />
                            <NOTES3 />
                            <NOTES4 />
                            <NOTES5 />
                          </CHARACTER_INFO>
                          <CHARACTERISTICS>
                            <STR XMLID="STR" ID="1794010513253" BASECOST="0.0" LEVELS="0" ALIAS="STR" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </STR>
                            <DEX XMLID="DEX" ID="1794010513510" BASECOST="0.0" LEVELS="0" ALIAS="DEX" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </DEX>
                            <CON XMLID="CON" ID="1794010513686" BASECOST="0.0" LEVELS="0" ALIAS="CON" POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </CON>
                            <BODY XMLID="BODY" ID="1794010513675" BASECOST="0.0" LEVELS="0" ALIAS="BODY" POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </BODY>
                            <INT XMLID="INT" ID="1794010513850" BASECOST="0.0" LEVELS="0" ALIAS="INT" POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </INT>
                            <EGO XMLID="EGO" ID="1794010513095" BASECOST="0.0" LEVELS="0" ALIAS="EGO" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </EGO>
                            <PRE XMLID="PRE" ID="1794010513246" BASECOST="0.0" LEVELS="0" ALIAS="PRE" POSITION="7" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </PRE>
                            <COM XMLID="COM" ID="1794010513696" BASECOST="0.0" LEVELS="0" ALIAS="COM" POSITION="8" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </COM>
                            <PD XMLID="PD" ID="1794010513814" BASECOST="0.0" LEVELS="0" ALIAS="PD" POSITION="9" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </PD>
                            <ED XMLID="ED" ID="1794010513254" BASECOST="0.0" LEVELS="0" ALIAS="ED" POSITION="10" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </ED>
                            <SPD XMLID="SPD" ID="1794010513533" BASECOST="0.0" LEVELS="0" ALIAS="SPD" POSITION="11" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </SPD>
                            <REC XMLID="REC" ID="1794010513753" BASECOST="0.0" LEVELS="0" ALIAS="REC" POSITION="12" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </REC>
                            <END XMLID="END" ID="1794010513337" BASECOST="0.0" LEVELS="0" ALIAS="END" POSITION="13" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </END>
                            <STUN XMLID="STUN" ID="1794010513374" BASECOST="0.0" LEVELS="0" ALIAS="STUN" POSITION="14" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </STUN>
                            <RUNNING XMLID="RUNNING" ID="1794010513737" BASECOST="0.0" LEVELS="0" ALIAS="Running" POSITION="15" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </RUNNING>
                            <SWIMMING XMLID="SWIMMING" ID="1794010513123" BASECOST="0.0" LEVELS="0" ALIAS="Swimming" POSITION="16" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </SWIMMING>
                            <LEAPING XMLID="LEAPING" ID="1794010513773" BASECOST="0.0" LEVELS="0" ALIAS="Leaping" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </LEAPING>
                          </CHARACTERISTICS>
                          <SKILLS />
                          <PERKS />
                          <TALENTS />
                          <MARTIALARTS />
                          <POWERS />
                          <DISADVANTAGES />
                          <EQUIPMENT />
                        </CHARACTER>
                    `;

const PC_6E_ZERO_POINT_XML = `
                        <?xml version="1.0" encoding="UTF-16"?>
                        <CHARACTER version="6.0" TEMPLATE="builtIn.Heroic6E.hdt">
                          <BASIC_CONFIGURATION BASE_POINTS="200" DISAD_POINTS="150" EXPERIENCE="0" RULES="Default" />
                          <CHARACTER_INFO CHARACTER_NAME="TEST 6e PC 0 Points" ALTERNATE_IDENTITIES="" PLAYER_NAME="" HEIGHT="78.74015748031496" WEIGHT="220.4622476037958" HAIR_COLOR="Brown" EYE_COLOR="Brown" CAMPAIGN_NAME="" GENRE="" GM="">
                            <BACKGROUND />
                            <PERSONALITY />
                            <QUOTE />
                            <TACTICS />
                            <CAMPAIGN_USE />
                            <APPEARANCE />
                            <NOTES1 />
                            <NOTES2 />
                            <NOTES3 />
                            <NOTES4 />
                            <NOTES5 />
                          </CHARACTER_INFO>
                          <CHARACTERISTICS>
                            <STR XMLID="STR" ID="1794010631690" BASECOST="0.0" LEVELS="0" ALIAS="STR" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </STR>
                            <DEX XMLID="DEX" ID="1794010631045" BASECOST="0.0" LEVELS="0" ALIAS="DEX" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </DEX>
                            <CON XMLID="CON" ID="1794010631628" BASECOST="0.0" LEVELS="0" ALIAS="CON" POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </CON>
                            <INT XMLID="INT" ID="1794010631424" BASECOST="0.0" LEVELS="0" ALIAS="INT" POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </INT>
                            <EGO XMLID="EGO" ID="1794010631523" BASECOST="0.0" LEVELS="0" ALIAS="EGO" POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </EGO>
                            <PRE XMLID="PRE" ID="1794010631625" BASECOST="0.0" LEVELS="0" ALIAS="PRE" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </PRE>
                            <OCV XMLID="OCV" ID="1794010631775" BASECOST="0.0" LEVELS="0" ALIAS="OCV" POSITION="7" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </OCV>
                            <DCV XMLID="DCV" ID="1794010631476" BASECOST="0.0" LEVELS="0" ALIAS="DCV" POSITION="8" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </DCV>
                            <OMCV XMLID="OMCV" ID="1794010631409" BASECOST="0.0" LEVELS="0" ALIAS="OMCV" POSITION="9" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </OMCV>
                            <DMCV XMLID="DMCV" ID="1794010631517" BASECOST="0.0" LEVELS="0" ALIAS="DMCV" POSITION="10" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </DMCV>
                            <SPD XMLID="SPD" ID="1794010631429" BASECOST="0.0" LEVELS="0" ALIAS="SPD" POSITION="11" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </SPD>
                            <PD XMLID="PD" ID="1794010631135" BASECOST="0.0" LEVELS="0" ALIAS="PD" POSITION="12" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </PD>
                            <ED XMLID="ED" ID="1794010631743" BASECOST="0.0" LEVELS="0" ALIAS="ED" POSITION="13" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </ED>
                            <REC XMLID="REC" ID="1794010631414" BASECOST="0.0" LEVELS="0" ALIAS="REC" POSITION="14" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </REC>
                            <END XMLID="END" ID="1794010630964" BASECOST="0.0" LEVELS="0" ALIAS="END" POSITION="15" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </END>
                            <BODY XMLID="BODY" ID="1794010631611" BASECOST="0.0" LEVELS="0" ALIAS="BODY" POSITION="16" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </BODY>
                            <STUN XMLID="STUN" ID="1794010631641" BASECOST="0.0" LEVELS="0" ALIAS="STUN" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </STUN>
                            <RUNNING XMLID="RUNNING" ID="1794010631778" BASECOST="0.0" LEVELS="0" ALIAS="Running" POSITION="18" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </RUNNING>
                            <SWIMMING XMLID="SWIMMING" ID="1794010631508" BASECOST="0.0" LEVELS="0" ALIAS="Swimming" POSITION="19" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </SWIMMING>
                            <LEAPING XMLID="LEAPING" ID="1794010631246" BASECOST="0.0" LEVELS="0" ALIAS="Leaping" POSITION="20" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                              <NOTES />
                            </LEAPING>
                          </CHARACTERISTICS>
                          <SKILLS />
                          <PERKS />
                          <TALENTS />
                          <MARTIALARTS />
                          <POWERS />
                          <DISADVANTAGES />
                          <EQUIPMENT />
                        </CHARACTER>
                    `;

const FIXTURES = freezeDeep([
    {
        title: "5e superheroic pc pays for what it buys",
        is5e: true,
        contents: PC_5E_SUPERHERO_SIMPLE_XML,
        hasCharacteristics: ["STR", "BODY", "END", "STUN"],
        doesNotHaveCharacteristics: [
            "DEF",
            "CUSTOM1",
            "CUSTOM2",
            "CUSTOM3",
            "CUSTOM4",
            "CUSTOM5",
            "CUSTOM6",
            "CUSTOM7",
            "CUSTOM8",
            "CUSTOM9",
            "CUSTOM10",
        ],
        hasMovementModes: ["RUNNING", "SWIMMING", "LEAPING"],
        doesNotHaveMovementModes: [],
        // Each name holds a different point total, so no two names read the same number. A claim that
        // read the wrong node then fails, instead of passing on a coincidence.
        values: {
            STR: { max: 11, realCost: 1 },
            DEX: { max: 12, realCost: 6 },
            CON: { max: 13, realCost: 6 },
            BODY: { max: 14, realCost: 8 },
            INT: { max: 15, realCost: 5 },
            EGO: { max: 16, realCost: 12 },
            PRE: { max: 17, realCost: 7 },
            COM: { max: 18, realCost: 4 },
            PD: { max: 2, realCost: 0 },
            ED: { max: 3, realCost: 0 },
            SPD: { max: 4, realCost: 18 },
            REC: { max: 5, realCost: 0 },
            END: { max: 26, realCost: 0 },
            STUN: { max: 27, realCost: 0 },
            OCV: { max: 4, realCost: 0 },
            DCV: { max: 4, realCost: 0 },
            OMCV: { max: 5, realCost: 0 },
            DMCV: { max: 5, realCost: 0 },
            RUNNING: { max: 27, realCost: 42 },
            SWIMMING: { max: 28, realCost: 26 },
            LEAPING: { max: 29, realCost: 27 },
        },
        totals: { realCost: 162, activePoints: 162 },
    },
    {
        title: "5e superheroic pc that buys characteristics back",
        is5e: true,
        contents: PC_5E_SUPERHERO_BUYBACK_XML,
        hasCharacteristics: ["STR", "BODY", "END", "STUN"],
        doesNotHaveCharacteristics: ["DEF"],
        hasMovementModes: ["RUNNING", "SWIMMING", "LEAPING"],
        doesNotHaveMovementModes: [],
        // Every characteristic is bought back below its template value, so the costs go negative.
        values: {
            STR: { max: 5, realCost: -5 },
            DEX: { max: 5, realCost: -15 },
            CON: { max: 5, realCost: -10 },
            BODY: { max: 5, realCost: -10 },
            INT: { max: 5, realCost: -5 },
            EGO: { max: 5, realCost: -10 },
            PRE: { max: 5, realCost: -5 },
            COM: { max: 5, realCost: -2 },
            PD: { max: 1, realCost: 0 },
            ED: { max: 0, realCost: -1 },
            SPD: { max: 1, realCost: 0 },
            REC: { max: 2, realCost: 0 },
            END: { max: 10, realCost: 0 },
            STUN: { max: 11, realCost: 0 },
            OCV: { max: 2, realCost: 0 },
            DCV: { max: 2, realCost: 0 },
            OMCV: { max: 2, realCost: 0 },
            DMCV: { max: 2, realCost: 0 },
            RUNNING: { max: 6, realCost: 0 },
            SWIMMING: { max: 2, realCost: 0 },
            LEAPING: { max: 1, realCost: 0 },
        },
        totals: { realCost: -63, activePoints: -63 },
    },
    {
        title: "5e normal pc with COM at -10",
        is5e: true,
        contents: PC_5E_MINUS_10_COM_XML,
        hasCharacteristics: ["COM"],
        doesNotHaveCharacteristics: ["DEF"],
        hasMovementModes: [],
        doesNotHaveMovementModes: [],
        // COM below 0 costs nothing until the export passes -20.
        values: { COM: { max: -10, realCost: 0 } },
        totals: {},
    },
    {
        title: "5e normal pc with COM at -30",
        is5e: true,
        contents: PC_5E_MINUS_30_COM_XML,
        hasCharacteristics: ["COM"],
        doesNotHaveCharacteristics: ["DEF"],
        hasMovementModes: [],
        doesNotHaveMovementModes: [],
        // COM past -20 buys Active Points back, so the export charges 10 for COM at -30.
        values: { COM: { max: -30, realCost: 10 } },
        totals: {},
    },
    {
        title: "6e pc with the automaton power that removes STUN",
        is5e: false,
        contents: PC_6E_AUTOMATON_BODY_DAMAGE_REMOVES_ABILITY_XML,
        hasCharacteristics: ["BODY"],
        // "Takes No STUN (loses abilities when takes BODY)" removes STUN from any actor type.
        doesNotHaveCharacteristics: ["STUN", "DEF"],
        hasMovementModes: [],
        doesNotHaveMovementModes: [],
        values: {},
        totals: {},
    },
    {
        title: "5e zero point pc",
        is5e: true,
        contents: PC_5E_ZERO_POINT_XML,
        hasCharacteristics: [
            "STR",
            "DEX",
            "CON",
            "BODY",
            "INT",
            "EGO",
            "PRE",
            "COM",
            "OCV",
            "DCV",
            "OMCV",
            "DMCV",
            "SPD",
            "PD",
            "ED",
            "REC",
            "END",
            "STUN",
        ],
        doesNotHaveCharacteristics: ["DEF", "BASESIZE", "SIZE"],
        hasMovementModes: ["RUNNING", "SWIMMING", "LEAPING"],
        doesNotHaveMovementModes: ["FLIGHT"],
        values: {
            BODY: { value: 10 },
            RUNNING: { value: 6 },
            SWIMMING: { value: 2 },
            LEAPING: { value: 2 },
        },
        totals: { realCost: 0, activePoints: 0 },
    },
    {
        title: "6e zero point pc",
        is5e: false,
        contents: PC_6E_ZERO_POINT_XML,
        hasCharacteristics: [
            "STR",
            "DEX",
            "CON",
            "BODY",
            "INT",
            "EGO",
            "PRE",
            "OCV",
            "DCV",
            "OMCV",
            "DMCV",
            "SPD",
            "PD",
            "ED",
            "REC",
            "END",
            "STUN",
        ],
        doesNotHaveCharacteristics: [
            "DEF",
            "BASESIZE",
            "SIZE",
            "COM",
            "CUSTOM1",
            "CUSTOM2",
            "CUSTOM3",
            "CUSTOM4",
            "CUSTOM5",
            "CUSTOM6",
            "CUSTOM7",
            "CUSTOM8",
            "CUSTOM9",
            "CUSTOM10",
        ],
        hasMovementModes: ["RUNNING", "SWIMMING", "LEAPING"],
        doesNotHaveMovementModes: ["FLIGHT"],
        values: {
            BODY: { value: 10 },
            RUNNING: { value: 12 },
            SWIMMING: { value: 4 },
            LEAPING: { value: 4 },
        },
        totals: { realCost: 0, activePoints: 0 },
    },
]);

/**
 * One row per rung of the STR lift table: the STR that enters the rung, the kilograms it answers, and
 * the text `formatLiftKg` prints for them.
 *
 * Each row pins both functions. The rows carry the print shapes: nothing to lift, decimal kilograms, a
 * thousands comma, a decimal ton, a decimal kiloton, and the STR 105+ formula (`50 ktons` at 105,
 * `75 ktons` at 110). Every unit keeps a space, `kg` included.
 *
 * 5E keeps a lift table through negative STR and through STR 1-4, where its amounts differ from 6E.
 */
const STR_LIFT_CASES_5E = freezeDeep([
    // 5E rungs below STR 5, which 6E has no equivalent for
    { str: -30, liftKg: 0, liftText: "0 kg" },
    { str: -24, liftKg: 0.8, liftText: "0.8 kg" },
    { str: -22, liftKg: 1, liftText: "1 kg" },
    { str: -19, liftKg: 1.6, liftText: "1.6 kg" },
    { str: -17, liftKg: 2, liftText: "2 kg" },
    { str: -14, liftKg: 3.2, liftText: "3.2 kg" },
    { str: -12, liftKg: 4, liftText: "4 kg" },
    { str: -9, liftKg: 6.4, liftText: "6.4 kg" },
    { str: -7, liftKg: 8, liftText: "8 kg" },
    { str: -5, liftKg: 12.5, liftText: "12.5 kg" },
    { str: -2, liftKg: 16, liftText: "16 kg" },
    { str: 0, liftKg: 25, liftText: "25 kg" },
    { str: 3, liftKg: 37, liftText: "37 kg" },
    // STR 5 and above, where both editions answer the same amounts
    { str: 5, liftKg: 50, liftText: "50 kg" },
    { str: 13, liftKg: 150, liftText: "150 kg" },
    { str: 40, liftKg: 6400, liftText: "6,400 kg" },
    { str: 45, liftKg: 12500, liftText: "12.5 tons" },
    { str: 95, liftKg: 12500000, liftText: "12.5 ktons" },
    { str: 110, liftKg: 75000000, liftText: "75 ktons" },
]);

/**
 * One row per rung of the 6E STR lift table, in the same shape as {@link STR_LIFT_CASES_5E}.
 *
 * 6E answers no lift at STR 0 and below, because its table stops at STR 1.
 */
const STR_LIFT_CASES_6E = freezeDeep([
    { str: 1, liftKg: 8, liftText: "8 kg" },
    { str: 2, liftKg: 16, liftText: "16 kg" },
    { str: 3, liftKg: 25, liftText: "25 kg" },
    { str: 4, liftKg: 38, liftText: "38 kg" },
    { str: 5, liftKg: 50, liftText: "50 kg" },
    { str: 8, liftKg: 75, liftText: "75 kg" },
    { str: 10, liftKg: 100, liftText: "100 kg" },
    { str: 13, liftKg: 150, liftText: "150 kg" },
    { str: 15, liftKg: 200, liftText: "200 kg" },
    { str: 18, liftKg: 300, liftText: "300 kg" },
    { str: 20, liftKg: 400, liftText: "400 kg" },
    { str: 23, liftKg: 600, liftText: "600 kg" },
    { str: 25, liftKg: 800, liftText: "800 kg" },
    { str: 28, liftKg: 1200, liftText: "1,200 kg" },
    { str: 30, liftKg: 1600, liftText: "1,600 kg" },
    { str: 35, liftKg: 3200, liftText: "3,200 kg" },
    { str: 40, liftKg: 6400, liftText: "6,400 kg" },
    { str: 45, liftKg: 12500, liftText: "12.5 tons" },
    { str: 50, liftKg: 25000, liftText: "25 tons" },
    { str: 55, liftKg: 50000, liftText: "50 tons" },
    { str: 60, liftKg: 100000, liftText: "100 tons" },
    { str: 65, liftKg: 200000, liftText: "200 tons" },
    { str: 70, liftKg: 400000, liftText: "400 tons" },
    { str: 75, liftKg: 800000, liftText: "800 tons" },
    { str: 80, liftKg: 1600000, liftText: "1.6 ktons" },
    { str: 85, liftKg: 3200000, liftText: "3.2 ktons" },
    { str: 90, liftKg: 6400000, liftText: "6.4 ktons" },
    { str: 95, liftKg: 12500000, liftText: "12.5 ktons" },
    { str: 100, liftKg: 25000000, liftText: "25 ktons" },
    { str: 105, liftKg: 50000000, liftText: "50 ktons" },
    { str: 110, liftKg: 75000000, liftText: "75 ktons" },
    // 6E stops at STR 1: nothing below it lifts anything
    { str: 0, liftKg: 0, liftText: "0 kg" },
    { str: -10, liftKg: 0, liftText: "0 kg" },
]);

/**
 * Running-throw distance per STR, in system units, on a 5E actor.
 *
 * 5E takes the same rung as 6E then halves the distance, so STR 10 answers 16 inches in 6E and 8 in 5E.
 * 5E also re-picks STR 1-4 from its own table, so STR 1 throws 2 inches there and not the 1 inch its
 * STR 1 rung would give.
 */
const STR_THROW_CASES_5E = freezeDeep([
    { str: 105, runningThrowSystemUnits: 84 },
    { str: 10, runningThrowSystemUnits: 8 },
    { str: 1, runningThrowSystemUnits: 2 },
    { str: -5, runningThrowSystemUnits: 1 },
    { str: -24, runningThrowSystemUnits: 0.5 },
    { str: -30, runningThrowSystemUnits: 0 },
]);

/**
 * Running-throw distance per STR, in system units, on a 6E actor. Same shape as
 * {@link STR_THROW_CASES_5E}.
 */
const STR_THROW_CASES_6E = freezeDeep([
    { str: 105, runningThrowSystemUnits: 168 },
    { str: 10, runningThrowSystemUnits: 16 },
    { str: 1, runningThrowSystemUnits: 2 },
    { str: 0, runningThrowSystemUnits: 0 },
]);

/**
 * Register the pc characteristic suite.
 *
 * One table row becomes one describe, and one claim becomes one test, so a report names the export, the
 * name, and the property that answered wrong. No test holds an assertion inside a loop.
 *
 * @param {object} quench The Quench instance.
 */
export function registerCharacteristicsPcTests(quench) {
    quench.registerBatch(
        `${game.system.id}.actor.characteristics.pc`,
        (context) => {
            const { afterEach, after, assert, before, beforeEach, describe, it } = context;
            const characteristicAssertions = createCharacteristicAssertions(assert);

            describe("PC characteristics", function () {
                setQuenchTimeout(this, 20000);

                for (const fixture of FIXTURES) {
                    describe(fixture.title, function () {
                        let actor;

                        before(async function () {
                            actor = await createQuenchActor({
                                quench: this,
                                contents: fixture.contents,
                                is5e: fixture.is5e,
                                actorType: "pc",
                            });
                        });

                        after(async function () {
                            await deleteQuenchActor({ quench: this, actor });
                        });

                        for (const characteristic of fixture.hasCharacteristics) {
                            it(`has ${characteristic}`, async function () {
                                characteristicAssertions.assertHasCharacteristic(actor, characteristic);
                            });
                        }

                        for (const characteristic of fixture.doesNotHaveCharacteristics) {
                            it(`does not have ${characteristic}`, async function () {
                                characteristicAssertions.assertDoesNotHaveCharacteristic(actor, characteristic);
                            });
                        }

                        for (const mode of fixture.hasMovementModes) {
                            it(`moves by ${mode}`, async function () {
                                characteristicAssertions.assertHasMovementMode(actor, mode);
                            });
                        }

                        for (const mode of fixture.doesNotHaveMovementModes) {
                            it(`does not move by ${mode}`, async function () {
                                characteristicAssertions.assertDoesNotHaveMovementMode(actor, mode);
                            });
                        }

                        for (const [name, properties] of Object.entries(fixture.values)) {
                            for (const [property, expected] of Object.entries(properties)) {
                                it(`${name} ${property} equals ${expected}`, async function () {
                                    characteristicAssertions.assertCharacteristicProperty(
                                        actor,
                                        name,
                                        property,
                                        expected,
                                    );
                                });
                            }
                        }

                        for (const [property, expected] of Object.entries(fixture.totals)) {
                            it(`${property} total equals ${expected}`, async function () {
                                characteristicAssertions.assertActorTotal(actor, property, expected);
                            });
                        }
                    });
                }

                describe("STR lift amount", function () {
                    describe("6e actor", function () {
                        let actor;

                        before(async function () {
                            actor = await createQuenchActor({
                                quench: this,
                                contents: PC_6E_ZERO_POINT_XML,
                                is5e: false,
                                actorType: "pc",
                            });
                        });

                        after(async function () {
                            await deleteQuenchActor({ quench: this, actor: actor });
                        });

                        for (const liftCase of STR_LIFT_CASES_6E) {
                            it(`STR ${liftCase.str} answers ${liftCase.liftKg} kg and prints ${liftCase.liftText}`, async function () {
                                const details = actor.strDetails(liftCase.str);

                                assert.strictEqual(details.liftKg, liftCase.liftKg);
                                assert.equal(formatLiftKg(liftCase.liftKg), liftCase.liftText);
                            });
                        }

                        for (const throwCase of STR_THROW_CASES_6E) {
                            it(`STR ${throwCase.str} throws ${throwCase.runningThrowSystemUnits} inches`, async function () {
                                const details = actor.strDetails(throwCase.str);

                                assert.strictEqual(details.runningThrowSystemUnits, throwCase.runningThrowSystemUnits);
                            });
                        }
                    });

                    describe("5e actor", function () {
                        let actor;

                        before(async function () {
                            actor = await createQuenchActor({
                                quench: this,
                                contents: PC_5E_SUPERHERO_SIMPLE_XML,
                                is5e: true,
                                actorType: "pc",
                            });
                        });

                        after(async function () {
                            await deleteQuenchActor({ quench: this, actor: actor });
                        });

                        for (const liftCase of STR_LIFT_CASES_5E) {
                            it(`STR ${liftCase.str} answers ${liftCase.liftKg} kg and prints ${liftCase.liftText}`, async function () {
                                const details = actor.strDetails(liftCase.str);

                                assert.strictEqual(details.liftKg, liftCase.liftKg);
                                assert.equal(formatLiftKg(liftCase.liftKg), liftCase.liftText);
                            });
                        }

                        for (const throwCase of STR_THROW_CASES_5E) {
                            it(`STR ${throwCase.str} throws ${throwCase.runningThrowSystemUnits} inches`, async function () {
                                const details = actor.strDetails(throwCase.str);

                                assert.strictEqual(details.runningThrowSystemUnits, throwCase.runningThrowSystemUnits);
                            });
                        }
                    });
                });

                describe("Derived strength block", function () {
                    // The cases above call strDetails with an explicit STR. These read the stored block, so
                    // they fail when the prepare pass stops writing it or reads a different characteristic.

                    describe("6e actor", function () {
                        let actor = null;

                        // One upload per test. The rung test writes STR, and a shared actor would carry that write
                        // into whichever test ran next.
                        beforeEach(async function () {
                            actor = await createQuenchActor({
                                quench: this,
                                contents: PC_6E_ZERO_POINT_XML,
                                is5e: false,
                                actorType: "pc",
                            });
                        });

                        afterEach(async function () {
                            await deleteQuenchActor({ quench: this, actor: actor });
                        });

                        it("writes the strength block from the STR the actor was built with", function () {
                            assert.deepEqual(JSON.parse(JSON.stringify(actor.system.strength)), {
                                liftKg: 100,
                                liftLbs: 220.46226218487757,
                                runningThrowSystemUnits: 16,
                            });
                        });

                        it("follows STR to the next rung", async function () {
                            await actor.update({ "system.characteristics.str.value": 13 });

                            assert.deepEqual(JSON.parse(JSON.stringify(actor.system.strength)), {
                                liftKg: 150,
                                liftLbs: 330.6933932773164,
                                runningThrowSystemUnits: 20,
                            });
                        });

                        it("never reaches _source", function () {
                            assert.notProperty(actor._source.system, "strength");
                        });
                    });

                    describe("5e actor", function () {
                        let actor = null;

                        before(async function () {
                            actor = await createQuenchActor({
                                quench: this,
                                contents: PC_5E_SUPERHERO_SIMPLE_XML,
                                is5e: true,
                                actorType: "pc",
                            });
                        });

                        after(async function () {
                            await deleteQuenchActor({ quench: this, actor: actor });
                        });

                        // STR 0 is the rung where the 5e block has to overwrite the zeros the main ladder
                        // leaves below STR 1. Each test states STR, so neither inherits the other's write.
                        it("overwrites the ladder zeros at STR 0", async function () {
                            await actor.update({ "system.characteristics.str.value": 0 });

                            assert.deepEqual(JSON.parse(JSON.stringify(actor.system.strength)), {
                                liftKg: 25,
                                liftLbs: 55.11556554621939,
                                runningThrowSystemUnits: 2,
                            });
                        });

                        it("keeps a half system unit on the throw", async function () {
                            await actor.update({ "system.characteristics.str.value": -24 });

                            assert.deepEqual(JSON.parse(JSON.stringify(actor.system.strength)), {
                                liftKg: 0.8,
                                liftLbs: 1.7636980974790206,
                                runningThrowSystemUnits: 0.5,
                            });
                        });
                    });
                });

                describe("Encumbrance", function () {
                    // The three helpers below take an actor or an effect, so both editions share them.
                    // Nothing here branches on edition.

                    // A world with the percentage at zero carries nothing, which would fail every case below
                    // for a reason the case does not control.
                    let carriedWeightPercentage = null;

                    before(async function () {
                        carriedWeightPercentage = await getAndSetGameSetting("equipmentWeightPercentage", 100);
                    });

                    after(async function () {
                        await getAndSetGameSetting("equipmentWeightPercentage", carriedWeightPercentage);
                    });

                    /**
                     * Read the penalty one characteristic takes from the effect.
                     *
                     * @param {object} effect Effect to read.
                     * @param {string} key Characteristic path, for example `"system.characteristics.running.max"`.
                     *
                     * @returns {number|undefined} The penalty, or undefined when the effect leaves that
                     *                               characteristic alone.
                     */
                    function penaltyValue(effect, key) {
                        return effect.system.changes.find((change) => change.key === key)?.value;
                    }

                    /**
                     * State the whole penalty an effect puts on the actor, as one comparable list.
                     *
                     * This answers "what does carrying this load cost the actor?" in a single value. Core keeps
                     * its changes in emission order, which is not a contract the test should pin, so the list is
                     * sorted. Naming each penalty also points at the one that differs in a failure message.
                     *
                     * @param {object} effect Effect to read.
                     *
                     * @returns {string[]} One `key=value` label per penalty the effect applies.
                     */
                    function appliedPenalties(effect) {
                        return effect.system.changes.map((change) => `${change.key}=${change.value}`).sort();
                    }

                    /**
                     * Add carried equipment to an actor.
                     *
                     * @param {HeroSystem6eActor} actor Actor to carry it.
                     * @param {string} name Item name, as a player reads it.
                     * @param {number} weightLbs Pounds the item weighs.
                     *
                     * @returns {Promise<HeroSystem6eItem>} The created item.
                     */
                    async function addCarriedWeight(actor, name, weightLbs) {
                        const chunk = `
                            <EQUIPMENT>
                                <POWER XMLID="EGOATTACK" ID="1709342586861" BASECOST="0.0" LEVELS="1"
                                    ALIAS="Ego Attack" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst"
                                    COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes"
                                    INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="${name}" USESTANDARDEFFECT="No"
                                    QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes" PRICE="0.0"
                                    WEIGHT="${weightLbs}" CARRIED="Yes"/>
                            </EQUIPMENT>
                        `;

                        return HeroSystem6eItem.create(HeroSystem6eItem.itemDataFromXml(chunk, actor), {
                            parent: actor,
                        });
                    }

                    /**
                     * Wait until the derived encumbrance penalty is present on the actor.
                     *
                     * The penalty is derived during data preparation, so it appears when the item write lands.
                     * The wait covers that round trip and nothing else.
                     *
                     * @param {HeroSystem6eActor} actor Actor to read.
                     */
                    async function waitForEncumbranceEffect(actor) {
                        await waitUntil(() => Boolean(actor.getEncumbrancePenaltyEffects()[0]), 5000);
                    }

                    describe("6e actor", function () {
                        /**
                         * The penalties each carried percentage puts on this actor.
                         *
                         * Movement values are metres, because a 6e system unit is one metre.
                         */
                        const PENALTY_CASES = freezeDeep([
                            {
                                weightLbs: 33,
                                pct: 15,
                                dcvPenalty: -1,
                                name: "Encumbered 15%",
                                penalties: ["system.characteristics.dcv.max=-1", "system.penalties.dexRoll=-1"],
                            },
                            {
                                weightLbs: 265,
                                pct: 120,
                                dcvPenalty: 0,
                                overCapacity: true,
                                name: "Over Encumbered",
                                penalties: [
                                    "system.characteristics.dcv.max=0",
                                    "system.characteristics.flight.max=0",
                                    "system.characteristics.leaping.max=0",
                                    "system.characteristics.running.max=0",
                                    "system.characteristics.swimming.max=0",
                                    "system.characteristics.swinging.max=0",
                                    "system.characteristics.teleportation.max=0",
                                    "system.characteristics.tunneling.max=0",
                                    "system.penalties.dexRoll=-5",
                                ],
                            },
                        ]);

                        let actor;

                        beforeEach(async function () {
                            actor = await createQuenchActor({
                                quench: this,
                                contents: PC_6E_ZERO_POINT_XML,
                                is5e: false,
                                actorType: "pc",
                            });
                        });

                        afterEach(async function () {
                            await deleteQuenchActor({ quench: this, actor: actor });
                        });

                        it("lifts 100 kg, the capacity the weights below assume", async function () {
                            assert.strictEqual(actor.strDetails(actor.getCharacteristic("str").value).liftKg, 100);
                        });

                        it("stores carried weight in both units", async function () {
                            await addCarriedWeight(actor, "Anvil", 50);

                            assert.strictEqual(actor.system.encumbrance.carriedWeightLbs, 50);
                            assert.closeTo(actor.system.encumbrance.carriedMassKg, 22.6796185, 1e-9);
                        });

                        it("the encumbrance effect tracks equipment the game updates", async function () {
                            const item = await addCarriedWeight(actor, "Backpack", 265);

                            // Equipment writes reach the penalty through HeroItem#_onUpdate, which does not await.
                            await item.update({ "system.CARRIED": false });
                            await item.update({ "system.CARRIED": true });
                            await waitUntil(() => Boolean(actor.getEncumbrancePenaltyEffects()[0]), 5000);

                            assert.equal(
                                actor.getEncumbrancePenaltyEffects()[0]?.flags?.[game.system.id]?.dcvPenalty,
                                0,
                            );

                            assert.equal(
                                actor.getEncumbrancePenaltyEffects()[0]?.flags?.[game.system.id]?.dexRollPenalty,
                                -5,
                            );
                        });

                        it("carried gear under 10 percent of the lift sets nothing", async function () {
                            await addCarriedWeight(actor, "Knife", 11);

                            // The derived block reporting the mass proves the write landed, so the missing effect
                            // below is a claim about the band and not about a write that never arrived.
                            await waitUntil(() => actor.system.encumbrance.carriedMassKg > 0, 5000);

                            assert.isUndefined(actor.getEncumbrancePenaltyEffects()[0]);
                        });

                        it("dropping the gear deletes the encumbrance effect", async function () {
                            const item = await addCarriedWeight(actor, "Anvil", 265);
                            await waitForEncumbranceEffect(actor);
                            assert.exists(actor.getEncumbrancePenaltyEffects()[0]);

                            // The actor item hook calls the penalty and does not await, so wait for that run.
                            await item.update({ "system.CARRIED": false });
                            await waitUntil(() => actor.getEncumbrancePenaltyEffects()[0] === undefined, 5000);

                            assert.isUndefined(actor.getEncumbrancePenaltyEffects()[0]);
                        });

                        // The two cases below set up through an item write only, with no prepareData call.
                        // A test that prepares by hand proves the derivation works, not that a write triggers it.
                        it("creating carried gear applies the encumbrance effect", async function () {
                            await addCarriedWeight(actor, "Load Block", 265);

                            await waitUntil(() => Boolean(actor.getEncumbrancePenaltyEffects()[0]), 5000);

                            assert.equal(
                                actor.getEncumbrancePenaltyEffects()[0]?.flags?.[game.system.id]?.dcvPenalty,
                                0,
                                "creating carried gear left no encumbrance effect behind",
                            );
                        });

                        it("deleting carried gear deletes the encumbrance effect", async function () {
                            const item = await addCarriedWeight(actor, "Load Block", 265);

                            await waitForEncumbranceEffect(actor);
                            assert.exists(actor.getEncumbrancePenaltyEffects()[0]);

                            await item.delete();

                            await waitUntil(() => actor.getEncumbrancePenaltyEffects()[0] === undefined, 5000);

                            assert.isUndefined(
                                actor.getEncumbrancePenaltyEffects()[0],
                                "deleting the carried gear left the encumbrance effect in place",
                            );
                        });

                        for (const penaltyCase of PENALTY_CASES) {
                            it(`${penaltyCase.pct} percent of a 100 kg lift answers DCV ${penaltyCase.dcvPenalty} and ${penaltyCase.penalties.length - 1} movement penalties`, async function () {
                                await addCarriedWeight(actor, `Load ${penaltyCase.weightLbs}lb`, penaltyCase.weightLbs);
                                await waitForEncumbranceEffect(actor);

                                const effect = actor.getEncumbrancePenaltyEffects()[0];

                                assert.equal(effect?.name, penaltyCase.name);
                                assert.equal(effect?.flags?.[game.system.id]?.dcvPenalty, penaltyCase.dcvPenalty);
                                assert.deepEqual(appliedPenalties(effect), penaltyCase.penalties);

                                assert.equal(
                                    actor.system.encumbrance.percent,
                                    penaltyCase.pct,
                                    `the block reported ${actor.system.encumbrance.percent} percent of capacity`,
                                );

                                if (penaltyCase.overCapacity) {
                                    // The change rows say 0. Only the resulting characteristics prove the mode is
                                    // OVERRIDE and not an addition of nothing.
                                    assert.equal(getCharacteristicMaxFromActor(actor, "DCV"), 0);
                                    assert.equal(getCharacteristicMaxFromActor(actor, "RUNNING"), 0);
                                }

                                // The DEX roll penalty rides system.penalties.dexRoll. It has no claim on the DEX
                                // characteristic (but we had a bug that added one).
                                assert.isUndefined(penaltyValue(effect, "system.characteristics.dex.max"));
                            });
                        }

                        it("a low lift capacity answers a proportional penalty, not the maximum penalty", async function () {
                            await actor.update({ "system.characteristics.str.value": 1 });
                            await addCarriedWeight(actor, "Bedroll", 7);
                            await waitForEncumbranceEffect(actor);

                            const effect = actor.getEncumbrancePenaltyEffects()[0];

                            // STR 1 is the smallest lift a 6e actor can have: 8 kg. So 7 lb is 40 percent of
                            // capacity. The metres lost double as the percent rises: 0, -2, -4, -8, -16 at
                            // 10, 25, 50, 75, 90 percent, and a 6e system unit is one metre.
                            assert.equal(effect?.flags?.[game.system.id]?.dcvPenalty, -2);
                            assert.equal(penaltyValue(effect, "system.characteristics.running.max"), -2);
                        });

                        it("an actor that lifts nothing is heavily encumbered by one pound", async function () {
                            await actor.update({ "system.characteristics.str.value": -26 });
                            await addCarriedWeight(actor, "Coin purse", 1);
                            await waitForEncumbranceEffect(actor);

                            const effect = actor.getEncumbrancePenaltyEffects()[0];

                            // A 6e actor at STR -26 lifts 0 kg, so a carried load has no capacity to measure
                            // against and answers Infinity percent. That is above capacity, so the effect sets
                            // DCV and running to 0.
                            assert.equal(effect?.flags?.[game.system.id]?.dcvPenalty, 0);
                            assert.equal(penaltyValue(effect, "system.characteristics.running.max"), 0);
                        });

                        it("an actor that lifts nothing is at 100 percent while carrying nothing", async function () {
                            await actor.update({ "system.characteristics.str.value": -26 });
                            await waitForEncumbranceEffect(actor);

                            const effect = actor.getEncumbrancePenaltyEffects()[0];

                            // No load against no capacity is the interpreted 100 percent case, and 100 percent
                            // is not above capacity, so the actor takes the 90 band with nothing carried. The 16
                            // metre penalty lands as -16, because a 6e system unit is one metre.
                            assert.equal(actor.system.encumbrance.percent, 100);
                            assert.equal(effect?.flags?.[game.system.id]?.dcvPenalty, -5);
                            assert.equal(penaltyValue(effect, "system.characteristics.running.max"), -16);
                        });

                        it("carrying 15 percent sets the lightly encumbered status", async function () {
                            // addCarriedWeight takes pounds: 33 lb is 15.0 kg against the fixture's 100 kg lift.
                            await addCarriedWeight(actor, "Anvil", 33);
                            await waitForEncumbranceEffect(actor);

                            assert.isTrue(actor.statuses.has("lightlyEncumbered"));

                            for (const statusId of ENCUMBERED_STATUS_IDS) {
                                if (statusId !== "lightlyEncumbered") {
                                    assert.isFalse(actor.statuses.has(statusId));
                                }
                            }
                        });

                        it("carrying half the lift sets the heavily encumbered status", async function () {
                            // 111 lb is 50.3 kg, just past half the 100 kg lift.
                            await addCarriedWeight(actor, "Barbell Rack", 111);
                            await waitForEncumbranceEffect(actor);

                            assert.isTrue(actor.statuses.has("heavilyEncumbered"));
                        });

                        it("a load past capacity sets overloaded and drops the band status", async function () {
                            // Pounds again: 33 lb is 15.0 kg, and the second item's 265 lb makes 135.2 kg
                            // against the 100 kg lift.
                            await addCarriedWeight(actor, "Crate", 33);
                            await waitForEncumbranceEffect(actor);
                            assert.isTrue(actor.statuses.has("lightlyEncumbered"));

                            await addCarriedWeight(actor, "Engine Block", 265);

                            // waitUntil answers false on timeout and throws nothing, so wait for the swap
                            // to either id and let the assertion name the one the rule must answer.
                            await waitUntil(
                                () => actor.statuses.has("overloaded") || actor.statuses.has("nearlyOverloaded"),
                                5000,
                            );

                            assert.isTrue(actor.statuses.has("overloaded"));
                            assert.isFalse(actor.statuses.has("lightlyEncumbered"));
                        });

                        it("the summary states the percent carried", async function () {
                            // 33 lb is 15.0 kg against the fixture's 100 kg lift.
                            await addCarriedWeight(actor, "Anvil", 33);
                            await waitUntil(() => actor.system.encumbrance.percent === 15, 5000);

                            assert.strictEqual(actor.encumbranceSummaryForDisplay, "15% Encumbered");
                        });

                        it("the summary says Over Encumbered when a load has no bound", async function () {
                            // 1 lb against a lift that STR -26 answers as zero.
                            await actor.update({ "system.characteristics.str.value": -26 });
                            await addCarriedWeight(actor, "Coin purse", 1);
                            await waitUntil(() => actor.system.encumbrance.carriedMassKg > 0, 5000);

                            assert.strictEqual(actor.encumbranceSummaryForDisplay, "Over Encumbered");
                        });

                        describe("With the equipment weight percentage at zero", function () {
                            let originalPercentage = null;

                            before(async function () {
                                originalPercentage = await getAndSetGameSetting("equipmentWeightPercentage", 0);
                            });

                            after(async function () {
                                await getAndSetGameSetting("equipmentWeightPercentage", originalPercentage);
                            });

                            it("the summary hides itself when the setting carries nothing", async function () {
                                await addCarriedWeight(actor, "Anvil", 33);

                                assert.strictEqual(actor.encumbranceSummaryForDisplay, "");
                            });

                            it("the derivation builds nothing when the setting carries nothing", async function () {
                                // Zero lift capacity is the load the rule can still see at zero: 0 of 0 answers
                                // 100 percent, which is the 90 band.
                                await actor.update({ "system.characteristics.str.value": -26 });
                                await addCarriedWeight(actor, "Coin purse", 1);

                                assert.isEmpty(
                                    actor.getEncumbrancePenaltyEffects(),
                                    "the derivation charged a band while the setting carries nothing",
                                );
                            });
                        });
                    });

                    describe("5e actor", function () {
                        /**
                         * The penalties the same carried percentages put on this actor.
                         *
                         * Movement values are inches, so each one is half the 6e figure. DCV carries no unit, so
                         * the DCV rows match the 6e table.
                         */
                        const PENALTY_CASES = freezeDeep([
                            {
                                weightLbs: 33,
                                pct: 15,
                                dcvPenalty: -1,
                                name: "Encumbered 15%",
                                penalties: ["system.characteristics.dcv.max=-1", "system.penalties.dexRoll=-1"],
                            },
                            {
                                weightLbs: 265,
                                pct: 120,
                                dcvPenalty: 0,
                                overCapacity: true,
                                name: "Over Encumbered",
                                penalties: [
                                    "system.characteristics.dcv.max=0",
                                    "system.characteristics.flight.max=0",
                                    "system.characteristics.leaping.max=0",
                                    "system.characteristics.running.max=0",
                                    "system.characteristics.swimming.max=0",
                                    "system.characteristics.swinging.max=0",
                                    "system.characteristics.teleportation.max=0",
                                    "system.characteristics.tunneling.max=0",
                                    "system.penalties.dexRoll=-5",
                                ],
                            },
                        ]);

                        let actor;

                        beforeEach(async function () {
                            actor = await createQuenchActor({
                                quench: this,
                                contents: PC_5E_SUPERHERO_SIMPLE_XML,
                                is5e: true,
                                actorType: "pc",
                            });
                        });

                        afterEach(async function () {
                            await deleteQuenchActor({ quench: this, actor: actor });
                        });

                        it("lifts 100 kg, the capacity the weights below assume", async function () {
                            assert.strictEqual(actor.strDetails(actor.getCharacteristic("str").value).liftKg, 100);
                        });

                        it("the encumbrance effect tracks equipment the game updates", async function () {
                            const item = await addCarriedWeight(actor, "Backpack", 265);

                            // Equipment writes reach the penalty through HeroItem#_onUpdate, which does not await.
                            await item.update({ "system.CARRIED": false });
                            await item.update({ "system.CARRIED": true });
                            await waitUntil(() => Boolean(actor.getEncumbrancePenaltyEffects()[0]), 5000);

                            assert.equal(
                                actor.getEncumbrancePenaltyEffects()[0]?.flags?.[game.system.id]?.dcvPenalty,
                                0,
                            );

                            assert.equal(
                                actor.getEncumbrancePenaltyEffects()[0]?.flags?.[game.system.id]?.dexRollPenalty,
                                -5,
                            );
                        });

                        it("carried gear under 10 percent of the lift sets nothing", async function () {
                            await addCarriedWeight(actor, "Knife", 11);

                            // The derived block reporting the mass proves the write landed, so the missing effect
                            // below is a claim about the band and not about a write that never arrived.
                            await waitUntil(() => actor.system.encumbrance.carriedMassKg > 0, 5000);

                            assert.isUndefined(actor.getEncumbrancePenaltyEffects()[0]);
                        });

                        it("dropping the gear deletes the encumbrance effect", async function () {
                            const item = await addCarriedWeight(actor, "Anvil", 265);
                            await waitForEncumbranceEffect(actor);
                            assert.exists(actor.getEncumbrancePenaltyEffects()[0]);

                            // The actor item hook calls the penalty and does not await, so wait for that run.
                            await item.update({ "system.CARRIED": false });
                            await waitUntil(() => actor.getEncumbrancePenaltyEffects()[0] === undefined, 5000);

                            assert.isUndefined(actor.getEncumbrancePenaltyEffects()[0]);
                        });

                        // The two cases below set up through an item write only, with no prepareData call.
                        // A test that prepares by hand proves the derivation works, not that a write triggers it.
                        it("creating carried gear applies the encumbrance effect", async function () {
                            await addCarriedWeight(actor, "Load Block", 265);

                            await waitUntil(() => Boolean(actor.getEncumbrancePenaltyEffects()[0]), 5000);

                            assert.equal(
                                actor.getEncumbrancePenaltyEffects()[0]?.flags?.[game.system.id]?.dcvPenalty,
                                0,
                                "creating carried gear left no encumbrance effect behind",
                            );
                        });

                        it("deleting carried gear deletes the encumbrance effect", async function () {
                            const item = await addCarriedWeight(actor, "Load Block", 265);

                            await waitForEncumbranceEffect(actor);
                            assert.exists(actor.getEncumbrancePenaltyEffects()[0]);

                            await item.delete();

                            await waitUntil(() => actor.getEncumbrancePenaltyEffects()[0] === undefined, 5000);

                            assert.isUndefined(
                                actor.getEncumbrancePenaltyEffects()[0],
                                "deleting the carried gear left the encumbrance effect in place",
                            );
                        });

                        for (const penaltyCase of PENALTY_CASES) {
                            it(`${penaltyCase.pct} percent of a 100 kg lift answers DCV ${penaltyCase.dcvPenalty} and ${penaltyCase.penalties.length - 1} movement penalties`, async function () {
                                await addCarriedWeight(actor, `Load ${penaltyCase.weightLbs}lb`, penaltyCase.weightLbs);
                                await waitForEncumbranceEffect(actor);

                                const effect = actor.getEncumbrancePenaltyEffects()[0];

                                assert.equal(effect?.name, penaltyCase.name);
                                assert.equal(effect?.flags?.[game.system.id]?.dcvPenalty, penaltyCase.dcvPenalty);
                                assert.deepEqual(appliedPenalties(effect), penaltyCase.penalties);

                                assert.equal(
                                    actor.system.encumbrance.percent,
                                    penaltyCase.pct,
                                    `the block reported ${actor.system.encumbrance.percent} percent of capacity`,
                                );

                                if (penaltyCase.overCapacity) {
                                    // The change rows say 0. Only the resulting characteristics prove the mode is
                                    // OVERRIDE and not an addition of nothing.
                                    assert.equal(getCharacteristicMaxFromActor(actor, "DCV"), 0);
                                    assert.equal(getCharacteristicMaxFromActor(actor, "RUNNING"), 0);
                                }

                                // The DEX roll penalty rides system.penalties.dexRoll. It has no claim on the DEX
                                // characteristic (but we had a bug that added one).
                                assert.isUndefined(penaltyValue(effect, "system.characteristics.dex.max"));
                            });
                        }

                        it("a low lift capacity answers a proportional penalty, not the maximum penalty", async function () {
                            await actor.update({ "system.characteristics.str.value": -5 });
                            await addCarriedWeight(actor, "Bedroll", 11);
                            await waitForEncumbranceEffect(actor);

                            const effect = actor.getEncumbrancePenaltyEffects()[0];

                            // A 5e actor at STR -5 still lifts 12.5 kg, so 11 lb is 40 percent of capacity. The
                            // metres lost double as the percent rises: 0, -2, -4, -8, -16 at 10, 25, 50, 75, 90
                            // percent. This actor stores inches, so the 2 metre penalty lands as -1.
                            assert.equal(effect?.flags?.[game.system.id]?.dcvPenalty, -2);
                            assert.equal(penaltyValue(effect, "system.characteristics.running.max"), -1);
                        });

                        it("an actor that lifts nothing is heavily encumbered by one pound", async function () {
                            await actor.update({ "system.characteristics.str.value": -26 });
                            await addCarriedWeight(actor, "Coin purse", 1);
                            await waitForEncumbranceEffect(actor);

                            const effect = actor.getEncumbrancePenaltyEffects()[0];

                            // A 5e actor lifts nothing only below STR -25, where its lift table ends. A carried
                            // load then has no capacity to measure against and answers Infinity percent. That is
                            // above capacity, so the effect sets DCV and running to 0.
                            assert.equal(effect?.flags?.[game.system.id]?.dcvPenalty, 0);
                            assert.equal(penaltyValue(effect, "system.characteristics.running.max"), 0);
                        });

                        it("an actor that lifts nothing is at 100 percent while carrying nothing", async function () {
                            await actor.update({ "system.characteristics.str.value": -26 });
                            await waitForEncumbranceEffect(actor);

                            const effect = actor.getEncumbrancePenaltyEffects()[0];

                            // No load against no capacity is the interpreted 100 percent case, and 100 percent
                            // is not above capacity, so the actor takes the 90 band with nothing carried. The 16
                            // metre penalty lands as -8 inches.
                            assert.equal(actor.system.encumbrance.percent, 100);
                            assert.equal(effect?.flags?.[game.system.id]?.dcvPenalty, -5);
                            assert.equal(penaltyValue(effect, "system.characteristics.running.max"), -8);
                        });
                    });
                });
            });
        },
        { displayName: "HERO: Characteristics (PC)" },
    );
}
