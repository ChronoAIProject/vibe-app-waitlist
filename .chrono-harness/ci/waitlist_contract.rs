//! The native React test consumes the same form cases when driving the built package.
use vstd::prelude::*;

verus! {
    pub const fn accepts_submission(
        first_present: bool,
        last_present: bool,
        valid_email: bool,
        honeypot_filled: bool,
        visible_widget: bool,
        token_present: bool,
    ) -> (accepted: bool)
        ensures accepted == (
            first_present && last_present && valid_email
            && !honeypot_filled && (visible_widget ==> token_present)
        ),
    {
        !honeypot_filled && first_present && last_present && valid_email
            && (!visible_widget || token_present)
    }
}

// Verus checks the rule above. Rust const evaluation checks every shared case at
// compilation. The TypeScript test checks the same cases against React.
#[cfg(not(verus_keep_ghost))]
const _: () = {
    let cases: [[bool; 7]; 8] = include!("../../test/form-cases.json");
    let mut index = 0;
    while index < cases.len() {
        let [first, last, email, bot, visible, token, expected] = cases[index];
        assert!(expected == accepts_submission(first, last, email, bot, visible, token));
        index += 1;
    }
};

// These checked-in inputs become dependencies in the verifier receipt.
verus! {
    pub fn checked_program_source(index: usize) -> &'static str {
        match index {
            0 => include_str!("../../.github/workflows/release.yml"),
            1 => include_str!("../../.config/mise/conf.d/waitlist.toml"),
            2 => include_str!("../../package.json"),
            3 => include_str!("../../eslint.config.js"),
            4 => include_str!("../../postcss.config.js"),
            5 => include_str!("../../tailwind.config.js"),
            6 => include_str!("../../vite.config.ts"),
            7 => include_str!("../../src/App.tsx"),
            8 => include_str!("../../src/components/Button.tsx"),
            9 => include_str!("../../src/components/Input.tsx"),
            10 => include_str!("../../src/components/Toast.tsx"),
            11 => include_str!("../../src/components/WaitlistModal.tsx"),
            12 => include_str!("../../src/index.ts"),
            13 => include_str!("../../src/main.tsx"),
            14 => include_str!("../../src/screens/WaitlistScreen.tsx"),
            15 => include_str!("../../test/public-types.ts"),
            16 => include_str!("../../test/waitlist.test.mts"),
            _ => include_str!("../../test/form-cases.json"),
        }
    }
}
