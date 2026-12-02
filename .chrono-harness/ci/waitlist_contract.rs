//! The native React test consumes the same form cases when driving the built package.
//! The package build, public types, and Release workflow checks run in their native operations.
use vstd::prelude::*;

verus! {
    pub open spec fn submission_allowed(
        first_present: bool,
        last_present: bool,
        valid_email: bool,
        honeypot_filled: bool,
        visible_widget: bool,
        token_present: bool,
    ) -> bool {
        first_present && last_present && valid_email
            && !honeypot_filled && (visible_widget ==> token_present)
    }

    pub const fn accepts_submission(
        first_present: bool,
        last_present: bool,
        valid_email: bool,
        honeypot_filled: bool,
        visible_widget: bool,
        token_present: bool,
    ) -> (accepted: bool)
        ensures accepted == submission_allowed(
            first_present, last_present, valid_email,
            honeypot_filled, visible_widget, token_present,
        ),
    {
        !honeypot_filled && first_present && last_present && valid_email
            && (!visible_widget || token_present)
    }

    // The React test reads this same table when exercising the built package.
    const FORM_CASES: [[bool; 7]; 8] = include!("../../test/form-cases.json");

    proof fn check_form_cases() {
        assert forall|i: int| 0 <= i < FORM_CASES@.len() implies {
            let case = #[trigger] FORM_CASES@[i];
            case@[6] == submission_allowed(
                case@[0], case@[1], case@[2], case@[3], case@[4], case@[5],
            )
        } by {};
    }
}
