import next from "eslint-config-next";

const eslintConfig = [
  ...next,
  {
    ignores: ["node_modules/**", ".next/**", "design_handoff_tripsplit/**"],
  },
];

export default eslintConfig;
