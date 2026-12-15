import type { SVGProps } from 'react';

function TyaFigure({ transform }: { transform: string }) {
  return (
    <g
      data-character="tya"
      transform={transform}
      stroke="#3a211a"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    >
      <ellipse
        className="tya-subject__shadow"
        cx="39"
        cy="111"
        rx="25"
        ry="3.7"
        fill="#271b20"
        fillOpacity="0.2"
        stroke="none"
      />

      <path
        className="tya-subject__ponytail"
        d="M29 19c-8-1-16-5-16-11 0-5 5-8 11-7 5 1 8 4 9 8 4-4 11-3 14 1 3 5 0 10-6 13-5 2-10 1-12-3Z"
        fill="#2b190f"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__ponytail-highlight"
        d="M18 7c5-3 11-1 14 4m4 5c4-4 8-4 10-2"
        fill="none"
        stroke="#674126"
        strokeWidth="1.4"
      />
      <ellipse
        className="tya-subject__hair-tie"
        cx="31"
        cy="13"
        rx="5"
        ry="3.3"
        fill="#e86582"
        strokeWidth="1.2"
      />

      <path
        className="tya-subject__pants"
        d="M28 78h13l-1 26H26l1-18Zm14 0h13l3 26H44l-3-18Z"
        fill="#202832"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__pants-detail"
        d="M34 83v17m14-17 3 17"
        fill="none"
        stroke="#4b5663"
        strokeWidth="1.2"
      />
      <path
        className="tya-subject__sneaker"
        d="M25 101h15l2 7c0 2-2 3-5 3H23c-2 0-3-2-2-4Z"
        fill="#c94d59"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__sneaker"
        d="M44 101h14l5 6c1 2-1 4-4 4H45c-2 0-3-1-3-3Z"
        fill="#c94d59"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__sneaker-sole"
        d="M22 107h19m3 0h17"
        fill="none"
        stroke="#fff1df"
        strokeWidth="2.5"
      />
      <path
        className="tya-subject__sneaker-lace"
        d="m27 104 9 3m12-3 9 3"
        fill="none"
        stroke="#ffe8d8"
        strokeWidth="1.1"
      />

      <path
        className="tya-subject__hood"
        d="M27 57c2-8 8-12 15-12s13 4 16 12l-6 5H33Z"
        fill="#d95676"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__tee"
        d="M32 55c3-2 6-3 10-3s8 1 11 3l-1 28H31Z"
        fill="#fff8ea"
        strokeWidth="1.4"
      />
      <path
        className="tya-subject__tee-mark"
        d="M36.5 60h11v3.4h-3.7v10h-3.6v-10h-3.7Z"
        fill="#cf4968"
        stroke="none"
      />
      <path
        className="tya-subject__hoodie"
        d="M29 55c-5 4-6 14-4 29h14l1-30c-4-1-7-1-11 1Z"
        fill="#e86582"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__hoodie"
        d="M54 55c5 5 6 14 5 29H45l-1-30c4-1 7-1 10 1Z"
        fill="#e86582"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__hoodie-edge"
        d="m38 56 2 27m6-27-1 27M28 78h9m10 0h10"
        fill="none"
        stroke="#a93657"
        strokeWidth="1.2"
      />
      <circle className="tya-subject__hoodie-zip" cx="42.5" cy="77" r="1" fill="#f4c86e" />
      <path
        className="tya-subject__hoodie-string"
        d="M37 56v7m11-7v7"
        fill="none"
        stroke="#fff1e5"
        strokeWidth="1"
      />

      <path
        className="tya-subject__resting-sleeve"
        d="M29 59c-7 5-9 13-8 22"
        fill="none"
        stroke="#e86582"
        strokeWidth="9"
      />
      <path
        className="tya-subject__resting-hand"
        d="M21 79c-2 1-3 4-1 6 2 2 5 1 6-2l-1-5Z"
        fill="#b8754f"
        strokeWidth="1.2"
      />
      <path
        className="tya-subject__high-five-sleeve"
        d="M54 60c7-3 11-9 15-14"
        fill="none"
        stroke="#e86582"
        strokeWidth="9"
      />
      <path
        className="tya-subject__high-five-arm"
        d="M68 47c3-3 5-5 7-7"
        fill="none"
        stroke="#b8754f"
        strokeWidth="5.5"
      />
      <path
        className="tya-subject__high-five-hand"
        d="M73 42c2-2 2-5 2-8 0-1 1-2 2-1l1 6c1 3 0 6-3 8-2 1-5-3-2-5Z"
        fill="#b8754f"
        strokeWidth="1.2"
      />

      <ellipse
        className="tya-subject__ear"
        cx="23"
        cy="37"
        rx="4"
        ry="5"
        fill="#b8754f"
        strokeWidth="1.2"
      />
      <ellipse
        className="tya-subject__face"
        cx="42"
        cy="34"
        rx="20"
        ry="21"
        fill="#c9865d"
        strokeWidth="1.6"
      />
      <path
        className="tya-subject__hair"
        d="M23 34c-2-12 4-22 17-23 12-1 21 7 22 18-7-5-12-10-13-15-4 7-13 12-26 13Zm2-5c1 9 0 15-5 20 8-1 12-6 12-14"
        fill="#321c12"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__hair-highlight"
        d="M30 20c7-7 17-8 25-1m-29 7c8-2 14-6 19-12"
        fill="none"
        stroke="#70452a"
        strokeWidth="1.5"
      />
      <path
        className="tya-subject__brow"
        d="M31 30c2-2 5-2 7 0m8-1c3-1 6 0 7 2"
        fill="none"
        stroke="#392017"
        strokeWidth="1.6"
      />
      <ellipse
        className="tya-subject__eye"
        cx="35"
        cy="36"
        rx="5"
        ry="6.5"
        fill="#fffaf2"
        strokeWidth="1.2"
      />
      <ellipse
        className="tya-subject__eye"
        cx="49"
        cy="36"
        rx="5"
        ry="6.5"
        fill="#fffaf2"
        strokeWidth="1.2"
      />
      <ellipse
        className="tya-subject__iris"
        cx="36.5"
        cy="36.5"
        rx="3.5"
        ry="4.7"
        fill="#34251d"
        stroke="none"
      />
      <ellipse
        className="tya-subject__iris"
        cx="50.5"
        cy="36.5"
        rx="3.5"
        ry="4.7"
        fill="#34251d"
        stroke="none"
      />
      <circle className="tya-subject__pupil" cx="37" cy="37" r="2.2" fill="#130f0d" />
      <circle className="tya-subject__pupil" cx="51" cy="37" r="2.2" fill="#130f0d" />
      <circle className="tya-subject__eye-light" cx="35.8" cy="34.8" r="1.15" fill="#fff" />
      <circle className="tya-subject__eye-light" cx="49.8" cy="34.8" r="1.15" fill="#fff" />
      <path
        className="tya-subject__nose"
        d="m43 40-1 3h2"
        fill="none"
        stroke="#9b5d41"
        strokeWidth="1"
      />
      <path
        className="tya-subject__smile"
        d="M37 47c4 4 9 4 13-1"
        fill="none"
        stroke="#742e32"
        strokeWidth="1.4"
      />
      <circle className="tya-subject__cheek" cx="31" cy="44" r="2.2" fill="#e58d82" stroke="none" />
      <circle className="tya-subject__cheek" cx="53" cy="44" r="2.2" fill="#e58d82" stroke="none" />
    </g>
  );
}

export function TwinTyaSubject(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 180 120"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      focusable="false"
      {...props}
    >
      <TyaFigure transform="translate(12 0)" />
      <TyaFigure transform="translate(168 0) scale(-1 1)" />
    </svg>
  );
}
