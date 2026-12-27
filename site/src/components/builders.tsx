import Image from "next/image";
import { T } from "@/components/text";
import { BUILDERS } from "@/lib/brand";

// A suspension bridge like the one in the logo, in its sky colors: the cable, its hangers and the deck.
const DECK = 262, height = (x: number) => 218 - 196 * ((x - 500) / 500) ** 2;
const hangers = (first: number) => Array.from({ length: 20 }, (_, i) => first + i * 50).map((x) => `M${x} ${height(x).toFixed(1)}V${DECK}`).join("");

/** The core builders, hanging from the bridge. Each portrait leads to their LinkedIn page. */
export const Builders = () => (
  <section className="relative overflow-hidden rounded-lg border border-line pb-7 md:col-span-2">
    <div className="mx-auto grid gap-3 px-6 pt-7 text-center md:h-[263px] md:max-w-[29rem] md:content-start md:px-0 md:pt-9">
      <h2 className="text-[2rem] leading-tight md:text-[2.4rem]"><T k="about.builders" /></h2>
      <p className="text-balance md:text-[17px]"><T k="about.feedback.text" /></p>
    </div>
    <svg viewBox={`0 0 1000 ${DECK + 1}`} preserveAspectRatio="none" fill="none" aria-hidden className="mt-3 block h-28 w-full md:absolute md:inset-x-0 md:top-0 md:mt-0 md:h-[263px] [&_path]:[vector-effect:non-scaling-stroke]">
      <defs><linearGradient id="bridge-sky" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2={DECK}><stop stopColor="#3c80b9" /><stop offset=".6" stopColor="#8fb0c6" /><stop offset="1" stopColor="#e3a77c" /></linearGradient></defs>
      <path d={hangers(12.5)} stroke="url(#bridge-sky)" />
      <path d={hangers(37.5)} stroke="url(#bridge-sky)" className="max-md:hidden" />
      <path d="M0 22Q500 414 1000 22" stroke="url(#bridge-sky)" strokeWidth="3" />
      <path d={`M0 ${DECK - 0.5}H1000`} stroke="#e3a77c" strokeWidth="3" />
    </svg>
    <ul className="grid grid-cols-2 gap-x-4 gap-y-7 px-6 sm:grid-cols-4 sm:gap-x-6 sm:px-7">
      {BUILDERS.map(({ name, linkedin, photo }) => (
        <li key={name}>
          <a href={linkedin} target="_blank" rel="noopener noreferrer" className="group block">
            <span className="block overflow-hidden rounded-b-lg border border-line">
              <Image src={photo} alt={name} width={464} height={464} unoptimized className="aspect-square w-full object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-105 motion-safe:group-focus-visible:scale-105" />
            </span>
            <span className="serif mt-3 block text-[1.3rem] leading-tight underline decoration-transparent decoration-1 underline-offset-4 transition-colors duration-300 group-hover:decoration-current sm:max-lg:text-lg">{name}</span>
          </a>
        </li>
      ))}
    </ul>
  </section>
);
