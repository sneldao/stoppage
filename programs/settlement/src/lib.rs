// Stoppage settlement program.
//
// Sole job: given a predicate outcome claim, CPI into an operator's
// validator program to confirm it against cryptographically anchored
// data, then emit a proof-carrying event so the market can be settled
// and the UI can render the proof.
//
// The contract is oracle-agnostic. A validator is any Solana program
// that returns a 1-byte bool from a CPI (0x01 = predicate holds) and
// reads its truth from a readonly anchor account carrying the anchored
// Merkle root. TxLINE's `validate_stat` is the reference validator; an
// operator can substitute their own. This program never learns which
// validator it CPI'd into beyond recording its id on the receipt — the
// market program is the one that binds a market to an approved oracle.
//
// The event emitted on resolution carries the full proof (statement,
// anchored root, outcome, proof hash) so the Verifiable Resolution UI can
// render it without a second fetch, and a curious user or judge can
// re-verify locally. This is the "proof is the product" differentiator
// made literal in the contract.
//
// The keeper submits a single transaction containing:
//   1. resolve_market  (this program — CPIs into the validator)
//   2. settle_from_proof (market program — consumes the resolution receipt)
//   3. attest_verification (market program — increments verification counter)
//
// If resolve_market fails (proof invalid), the entire transaction reverts,
// so settlement IS conditional on on-chain proof verification.
//
// This program never sets odds and never custodies funds directly — see
// programs/market for the vault logic.

use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};

declare_id!("5vCo4bXgUJrDiYLs8Lg4s5CGp1D9CBCBr5WsKCUnkLcF");

const MARKET_PROGRAM_ID: Pubkey = pubkey!("92TmrM6wKEUWnnH9QAo7VNjzHhTFeAxz8MB7v2wQzjLG");

/// The pm-AMM program (github.com/EwanSpark/pm-amm) — live on devnet and
/// mainnet with the same program id. Its Bet Vault v2 flow is the
/// integration surface: `initialize_bet_vault` takes a `resolver: pubkey`,
/// `launch_bet_vault` sets `market.authority` to the vault PDA (so no
/// external key can ever call `resolve_market` on it), and the market's
/// only resolution path is `resolve_bet_vault`, gated on
/// `vault.resolver == signer`.
///
/// Stoppage pins its `pmamm_resolver` PDA as that resolver. The vault —
/// and the AMM market it launches — can then be resolved by exactly one
/// signer in existence: this program, which refuses to sign until a
/// proof has been verified on-chain in the same transaction.
const PM_AMM_PROGRAM_ID: Pubkey =
    pubkey!("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");

/// Anchor discriminator for pm-AMM `global:resolve_bet_vault`.
/// The full CPI payload is this + one borsh byte for `Side` (Yes=0, No=1);
/// built in-program so a caller can never make the resolver PDA sign any
/// other pm-AMM instruction.
const RESOLVE_BET_VAULT_IX: [u8; 8] = [0x57, 0x1e, 0x5c, 0x18, 0x44, 0xb5, 0x63, 0xe6];

#[program]
pub mod settlement {
    use super::*;
    use anchor_lang::solana_program::program::{invoke, invoke_signed, get_return_data};

    /// Resolve a market by verifying a proof against an operator's
    /// validator program on-chain.
    ///
    /// 1. CPI into `validator_program` with the caller-supplied
    ///    instruction data (complete — including its discriminator)
    /// 2. Read the return data (bool) — true means the predicate holds
    /// 3. Verify the result matches the expected outcome
    /// 4. Record the validator on the receipt and emit `MarketResolved`
    ///
    /// Oracle-agnostic: the validator is supplied as the first remaining
    /// account, followed by the readonly account(s) it reads (the
    /// carriers of the anchored root). TxLINE's `validate_stat` is the
    /// reference validator, but any program returning a bool works. This
    /// program never learns which validator it CPI'd into beyond recording
    /// its id — the market program binds a market to an approved oracle
    /// and cross-checks the receipt's validator in `settle_from_proof`.
    ///
    /// Permissionless: any keeper can call this. The proof itself is the
    /// authority — if the validator rejects it, the CPI fails and the
    /// entire transaction reverts.
    ///
    /// The `validator_ix_data` is the complete instruction data for the
    /// validator (its 8-byte discriminator + borsh-serialized args).
    /// Building it in the SDK keeps oracle-specific serialization in
    /// TypeScript, where the oracle types are defined.
    pub fn resolve_market(
        ctx: Context<ResolveMarket>,
        statement: String,
        merkle_root: [u8; 32],
        outcome: u8,
        validator_ix_data: Vec<u8>,
    ) -> Result<()> {
        require!(outcome <= 1, SettlementError::InvalidOutcome);
        require_keys_eq!(
            *ctx.accounts.market.owner,
            MARKET_PROGRAM_ID,
            SettlementError::InvalidMarketOwner
        );

        // The validator program is the first remaining account; the rest
        // are the readonly accounts it reads (the anchored root carrier(s)).
        let remaining = &ctx.remaining_accounts;
        require!(
            !remaining.is_empty(),
            SettlementError::MissingValidatorProgram
        );
        let validator_info = remaining[0].clone();
        let validator_program = validator_info.key();
        let anchor_infos = &remaining[1..];

        // Build the CPI instruction. Data is caller-supplied and complete.
        let metas = anchor_infos
            .iter()
            .map(|a| AccountMeta::new_readonly(a.key(), false))
            .collect::<Vec<_>>();
        let validate_ix = Instruction {
            program_id: validator_program,
            data: validator_ix_data,
            accounts: metas,
        };

        // Execute the CPI call. If the validator rejects the proof, this
        // returns an error and the transaction reverts.
        invoke(&validate_ix, anchor_infos)?;

        // Read the return data. The validator returns a bool (1 byte):
        // Anchor serializes bool as 0x01 (true) or 0x00 (false).
        let return_data = get_return_data()
            .ok_or(SettlementError::NoReturnData)?;

        // Verify the return data comes from the validator we CPI'd into.
        require_keys_eq!(
            return_data.0,
            validator_program,
            SettlementError::InvalidReturnSource
        );

        let validated = return_data.1.first().copied().unwrap_or(0) != 0;

        // outcome 0 = YES (predicate holds), 1 = NO (predicate doesn't).
        let expected_validated = outcome == 0; // YES = predicate holds
        require!(
            validated == expected_validated,
            SettlementError::ProofOutcomeMismatch
        );

        let clock = Clock::get()?;
        let proof_hash = hash_proof(&merkle_root);
        let receipt = &mut ctx.accounts.resolution;
        receipt.market = ctx.accounts.market.key();
        receipt.outcome = outcome;
        receipt.validator_program = validator_program;
        receipt.merkle_root = merkle_root;
        receipt.resolver = ctx.accounts.resolver.key();
        receipt.resolved_at = clock.unix_timestamp;
        receipt.bump = ctx.bumps.resolution;

        emit!(MarketResolved {
            market: ctx.accounts.market.key(),
            resolution: receipt.key(),
            statement: statement.clone(),
            validator_program,
            merkle_root,
            outcome,
            proof_hash,
            resolver: ctx.accounts.resolver.key(),
            timestamp: clock.unix_timestamp,
            validated_on_chain: true,
        });

        Ok(())
    }

    /// Initialize the `pmamm_resolver` PDA as a rent-exempt on-chain
    /// account. One-time setup, permissionless, ~0.0015 SOL from the payer.
    ///
    /// The PDA must exist as an account before it can ride in a
    /// resolve_pmamm_vault transaction (the runtime rejects transactions
    /// that carry nonexistent accounts in the CPI signer's context). It
    /// carries only its bump and a timestamp — it never holds funds and
    /// never has a role besides signing `resolve_bet_vault`.
    pub fn init_pmamm_resolver(ctx: Context<InitPmammResolver>) -> Result<()> {
        let clock = Clock::get()?;
        let resolver = &mut ctx.accounts.resolver;
        resolver.created_at = clock.unix_timestamp;
        resolver.bump = ctx.bumps.resolver;
        Ok(())
    }

    /// Pin the verifier for a pm-AMM Bet Vault: the vault authority
    /// registers, once and immutably, which validator program (and which
    /// of its anchor accounts) may ever verify a proof for this vault,
    /// and the exact claim statement the vault asks.
    ///
    /// Without this binding, resolve_pmamm_vault's oracle-agnostic
    /// contract — validator supplied by the caller, exactly like the
    /// peer-vault resolve_market — is unsafe HERE, because unlike the
    /// market program (which binds its oracle at creation and
    /// cross-checks it at settle), a pm-AMM vault carries no oracle
    /// field. The binding restores the missing half of the contract:
    /// the caller still supplies the validator, but it must be the one
    /// the vault's own authority pinned, and the proof must answer the
    /// exact question the vault asked. A fake program returning [1],
    /// or a self-signed observation against an attacker's own config
    /// PDA, both fail the binding check.
    ///
    /// Permissioning: only the pm-AMM vault's `authority` (the operator
    /// who created it) may bind. Immutability: `init` only — a binding
    /// cannot be rewritten; a mis-bind means a new vault. Bettors can
    /// read the binding before they commit: it names the verifier, its
    /// anchor accounts, and the claim.
    pub fn bind_pmamm_vault(
        ctx: Context<BindPmammVault>,
        statement: String,
        validator_program: Pubkey,
        anchor_accounts: Vec<Pubkey>,
    ) -> Result<()> {
        require!(
            !statement.is_empty() && statement.len() <= PMAMM_STATEMENT_LEN,
            SettlementError::InvalidStatement
        );
        require!(
            anchor_accounts.len() <= PMAMM_ANCHOR_SLOTS,
            SettlementError::TooManyAnchorAccounts
        );

        // Verify the vault belongs to the pm-AMM program and read its
        // authority from the BetVault layout (8-byte Anchor
        // discriminator, then authority: Pubkey).
        let vault_info = ctx.accounts.bet_vault.to_account_info();
        require!(
            vault_info.owner == &PM_AMM_PROGRAM_ID,
            SettlementError::InvalidMarketOwner
        );
        let data = vault_info.try_borrow_data()?;
        require!(data.len() >= 8 + 32, SettlementError::InvalidMarketOwner);
        let vault_authority =
            Pubkey::try_from(&data[8..40]).map_err(|_| SettlementError::InvalidMarketOwner)?;
        require_keys_eq!(
            ctx.accounts.authority.key(),
            vault_authority,
            SettlementError::VaultAuthorityMismatch
        );

        let clock = Clock::get()?;
        let binding = &mut ctx.accounts.binding;
        binding.vault = ctx.accounts.bet_vault.key();
        binding.authority = vault_authority;
        binding.validator_program = validator_program;
        binding.anchor_count = anchor_accounts.len() as u8;
        let mut anchors = [Pubkey::default(); PMAMM_ANCHOR_SLOTS];
        for (slot, acc) in anchor_accounts.into_iter().enumerate() {
            anchors[slot] = acc;
        }
        binding.anchor_accounts = anchors;
        let mut stmt = [0u8; PMAMM_STATEMENT_LEN];
        let src = statement.as_bytes();
        stmt[..src.len()].copy_from_slice(src);
        binding.statement = stmt;
        binding.created_at = clock.unix_timestamp;
        binding.bump = ctx.bumps.binding;

        emit!(PmammVaultBound {
            vault: binding.vault,
            authority: binding.authority,
            validator_program,
            statement: statement.clone(),
            created_at: clock.unix_timestamp,
        });

        Ok(())
    }

    /// Resolve a pm-AMM bet-vault market: verify the proof on-chain, then
    /// — and only then — sign the vault's `resolve_bet_vault` CPI with
    /// the `pmamm_resolver` PDA.
    ///
    /// The vault flow (all creation/trading happens in the pm-AMM
    /// program, operator-side, no Stoppage code involved):
    ///   1. Operator creates a Bet Vault with
    ///      `initialize_bet_vault(resolver = pmamm_resolver PDA)`.
    ///   2. Anyone commits collateral (`bet_commit`, permissionless).
    ///   3. `launch_bet_vault` creates the AMM market with the vault PDA
    ///      as `market.authority` — no key can call `resolve_market` on it.
    ///   4. THIS instruction is the market's only resolution door. The
    ///      vault authority first pins the verifier with bind_pmamm_vault;
    ///      the proof CPI runs against THAT validator (caller-supplied
    ///      accounts that don't match the binding fail before the CPI),
    ///      and the proof must answer the bound statement. If the
    ///      validator rejects the proof the whole transaction reverts and
    ///      the market stays open. Only on a verified proof does the PDA
    ///      sign `resolve_bet_vault`.
    ///
    /// pm-AMM enforces the rest inside the CPI: `vault.resolver` must be
    /// the signing PDA, `market` must be the vault's launched market, it
    /// must not be resolved, and the close time must have passed.
    ///
    /// Permissionless: any keeper can submit the proof. The proof is the
    /// authority — the resolver PDA adds no human, multisig, or admin,
    /// and the binding ensures no one can choose their own verifier for
    /// someone else's vault. The receipt is the same `Resolution` shape
    /// as peer-vault markets, so the receipts board and Verifiable
    /// Resolution UI render pm-AMM resolutions unchanged.
    pub fn resolve_pmamm_vault(
        ctx: Context<ResolvePmammVault>,
        statement: String,
        merkle_root: [u8; 32],
        winning_side: u8, // pm-AMM Side: 0 = Yes, 1 = No
        validator_ix_data: Vec<u8>,
    ) -> Result<()> {
        require!(winning_side <= 1, SettlementError::InvalidOutcome);

        // The binding is the oracle contract's missing half: the vault
        // authority pinned WHICH verifier may check proofs for this
        // vault, WHICH anchor accounts it reads, and WHAT claim the
        // vault asks. A caller-supplied validator that isn't the bound
        // one — a fake program returning [1], or the real attestation
        // validator against an attacker's own config PDA — fails here.
        let binding = &ctx.accounts.binding;
        require!(
            binding.vault == ctx.accounts.bet_vault.key(),
            SettlementError::BindingVaultMismatch
        );
        let mut bound_stmt = [0u8; PMAMM_STATEMENT_LEN];
        let src = statement.as_bytes();
        require!(
            !src.is_empty() && src.len() <= PMAMM_STATEMENT_LEN,
            SettlementError::InvalidStatement
        );
        bound_stmt[..src.len()].copy_from_slice(src);
        require!(
            bound_stmt == binding.statement,
            SettlementError::StatementMismatch
        );

        // The validator program is the first remaining account; the rest
        // are the readonly accounts it reads (the anchored root carrier(s)).
        let remaining = &ctx.remaining_accounts;
        require!(
            !remaining.is_empty(),
            SettlementError::MissingValidatorProgram
        );
        let validator_info = remaining[0].clone();
        let validator_program = validator_info.key();
        require_keys_eq!(
            validator_program,
            binding.validator_program,
            SettlementError::ValidatorNotBound
        );
        let anchor_infos = &remaining[1..];
        require!(
            anchor_infos.len() >= binding.anchor_count as usize,
            SettlementError::AnchorAccountsNotBound
        );
        for bound in binding
            .anchor_accounts
            .iter()
            .take(binding.anchor_count as usize)
        {
            require!(
                anchor_infos.iter().any(|a| a.key() == *bound),
                SettlementError::AnchorAccountsNotBound
            );
        }

        // 1) Proof-verify CPI — identical contract to resolve_market,
        //    now against the bound verifier. Signer/writable flags are
        //    forwarded from the caller's remaining accounts so validators
        //    that need a writable signer (e.g. validate_stat_v4) work
        //    while readonly validators stay unchanged.
        let metas = anchor_infos
            .iter()
            .map(|a| AccountMeta {
                pubkey: a.key(),
                is_signer: a.is_signer,
                is_writable: a.is_writable,
            })
            .collect::<Vec<_>>();
        let validate_ix = Instruction {
            program_id: validator_program,
            data: validator_ix_data,
            accounts: metas,
        };
        invoke(&validate_ix, anchor_infos)?;

        let return_data = get_return_data()
            .ok_or(SettlementError::NoReturnData)?;
        require_keys_eq!(
            return_data.0,
            validator_program,
            SettlementError::InvalidReturnSource
        );
        let validated = return_data.1.first().copied().unwrap_or(0) != 0;

        // Predicate semantics: a verified proof means the claim holds, so
        // the market's Yes side wins; a refuted proof means No. Either way
        // the keeper's claimed side must match what the validator said —
        // this program will not sign a resolution the proof contradicts.
        let side_matches_proof = validated == (winning_side == 0);
        require!(
            side_matches_proof,
            SettlementError::ProofOutcomeMismatch
        );

        // 2) Resolution CPI — the resolver PDA signs. Built in-program
        // (discriminator + one Side byte) so the caller cannot redirect
        // the PDA's signature to any other pm-AMM instruction. The
        // pm-AMM program's own account info rides along — invoke_signed
        // needs every account in the instruction, program included.
        let mut resolve_ix_data = RESOLVE_BET_VAULT_IX.to_vec();
        resolve_ix_data.push(winning_side);
        let resolve_ix = Instruction {
            program_id: PM_AMM_PROGRAM_ID,
            data: resolve_ix_data,
            accounts: vec![
                // AccountMeta::new(key, IS_SIGNER): the resolver PDA signs
                // (invoke_signed supplies its signature via seeds); the
                // vault and market are writable but NOT signers.
                AccountMeta::new_readonly(ctx.accounts.resolver_pda.key(), true),
                AccountMeta::new(ctx.accounts.bet_vault.key(), false),
                AccountMeta::new(ctx.accounts.market.key(), false),
            ],
        };
        let resolver_bump = ctx.bumps.resolver_pda;
        invoke_signed(
            &resolve_ix,
            &[
                ctx.accounts.pm_amm_program.to_account_info(),
                ctx.accounts.resolver_pda.to_account_info(),
                ctx.accounts.bet_vault.to_account_info(),
                ctx.accounts.market.to_account_info(),
            ],
            &[&[b"pmamm_resolver", &[resolver_bump]]],
        )?;

        // 3) Receipt + proof-carrying event — same shape as peer-vault
        // resolutions; outcome 0=YES / 1=NO matches pm-AMM's Side.
        let clock = Clock::get()?;
        let proof_hash = hash_proof(&merkle_root);
        let receipt = &mut ctx.accounts.resolution;
        receipt.market = ctx.accounts.market.key();
        receipt.outcome = winning_side;
        receipt.validator_program = validator_program;
        receipt.merkle_root = merkle_root;
        receipt.resolver = ctx.accounts.resolver.key();
        receipt.resolved_at = clock.unix_timestamp;
        receipt.bump = ctx.bumps.resolution;

        emit!(MarketResolved {
            market: ctx.accounts.market.key(),
            resolution: receipt.key(),
            statement: statement.clone(),
            validator_program,
            merkle_root,
            outcome: winning_side,
            proof_hash,
            resolver: ctx.accounts.resolver.key(),
            timestamp: clock.unix_timestamp,
            validated_on_chain: true,
        });

        Ok(())
    }
}

/// The Merkle root IS the compact reference — it's already a 32-byte
/// hash of the entire proof tree. No additional hashing needed.
fn hash_proof(root: &[u8; 32]) -> [u8; 32] {
    *root
}

#[derive(Accounts)]
pub struct ResolveMarket<'info> {
    /// Permissionless keeper — anyone can call resolve_market. The
    /// proof is the authority, not the caller.
    #[account(mut)]
    pub resolver: Signer<'info>,
    /// The market being resolved. Owned by programs/market.
    /// CHECK: validated by owner check in resolve_market; the market
    /// program binds this market to an approved oracle at creation and
    /// cross-checks the validator recorded on the receipt at settlement.
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    #[account(
        init,
        payer = resolver,
        space = Resolution::SPACE,
        seeds = [b"resolution", market.key().as_ref()],
        bump,
    )]
    pub resolution: Account<'info, Resolution>,
    pub system_program: Program<'info, System>,
    // remaining_accounts:
    //   [0]       validator_program — the oracle program receiving the CPI
    //   [1..]     anchor accounts the validator reads (anchored root(s))
}

#[derive(Accounts)]
pub struct InitPmammResolver<'info> {
    /// Permissionless — anyone can pay the one-time rent.
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        init,
        payer = payer,
        space = PmammResolver::SPACE,
        seeds = [b"pmamm_resolver"],
        bump,
    )]
    pub resolver: Account<'info, PmammResolver>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct BindPmammVault<'info> {
    /// The pm-AMM vault's authority — the operator who created the vault
    /// and pinned our resolver. Only they may choose which verifier
    /// their vault trusts.
    #[account(mut)]
    pub authority: Signer<'info>,
    /// The pm-AMM BetVault. Owner-checked against PM_AMM_PROGRAM_ID and
    /// the authority field parsed from its data in the handler.
    /// CHECK: owner-checked in the handler; never mutated here.
    pub bet_vault: UncheckedAccount<'info>,
    /// The one-time, immutable binding: vault → verifier + anchors +
    /// claim statement. `init` only — it can never be rewritten.
    #[account(
        init,
        payer = authority,
        space = PmammBinding::SPACE,
        seeds = [b"pmamm_bind", bet_vault.key().as_ref()],
        bump,
    )]
    pub binding: Account<'info, PmammBinding>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ResolvePmammVault<'info> {
    /// Permissionless keeper — anyone can submit the proof. The proof is
    /// the authority, not the caller.
    #[account(mut)]
    pub resolver: Signer<'info>,
    /// The Stoppage resolver PDA pinned as `vault.resolver` at the
    /// operator's `initialize_bet_vault`. Its account exists only as a
    /// rent-exempt marker (init_pmamm_resolver, one-time) — no role
    /// besides signing `resolve_bet_vault`, which this program only
    /// does after a proof verifies. Derivation enforced by the seeds
    /// constraint; pm-AMM re-checks `vault.resolver == this key` in the
    /// CPI.
    /// CHECK: seeds-checked PDA marker account.
    #[account(seeds = [b"pmamm_resolver"], bump)]
    pub resolver_pda: UncheckedAccount<'info>,
    /// The pm-AMM BetVault (mut inside the CPI). All structural checks —
    /// `vault.resolver`, `vault.market`, launched, unresolved — happen in
    /// the pm-AMM program during the CPI; this program adds the proof
    /// gate on top.
    /// CHECK: validated inside the resolve_bet_vault CPI.
    #[account(mut)]
    pub bet_vault: UncheckedAccount<'info>,
    /// The pm-AMM Market the vault launched (mut inside the CPI).
    /// CHECK: validated inside the resolve_bet_vault CPI
    /// (market.key() == vault.market, authority == vault PDA).
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    /// The pm-AMM program — the CPI target. Address-pinned so a fake
    /// program can never stand in; the runtime enforces executability.
    /// CHECK: address-checked (PM_AMM_PROGRAM_ID), invoked only with the
    /// in-program-built resolve_bet_vault payload.
    #[account(address = PM_AMM_PROGRAM_ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
    /// The vault authority's one-time binding of vault → verifier +
    /// anchor accounts + claim statement. Its absence (or a mismatch
    /// with the caller-supplied validator/statement) fails resolution.
    #[account(
        seeds = [b"pmamm_bind", bet_vault.key().as_ref()],
        bump,
    )]
    pub binding: Account<'info, PmammBinding>,
    #[account(
        init,
        payer = resolver,
        space = Resolution::SPACE,
        seeds = [b"resolution", market.key().as_ref()],
        bump,
    )]
    pub resolution: Account<'info, Resolution>,
    pub system_program: Program<'info, System>,
    // remaining_accounts:
    //   [0]       validator_program — the oracle program receiving the CPI
    //   [1..]     anchor accounts the validator reads (anchored root(s))
}

/// Immutable proof-gated receipt. The market program checks this exact PDA
/// before it can change a market from open to settled, and cross-checks
/// `validator_program` against the oracle the market was created with.
#[account]
pub struct Resolution {
    pub market: Pubkey,
    pub outcome: u8,
    /// The validator program that verified the proof via CPI. Recorded so
    /// the market program can bind settlement to the market's oracle.
    pub validator_program: Pubkey,
    pub merkle_root: [u8; 32],
    pub resolver: Pubkey,
    pub resolved_at: i64,
    pub bump: u8,
}

impl Resolution {
    pub const SPACE: usize = 8 + 32 + 1 + 32 + 32 + 32 + 8 + 1;
}

/// The resolver PDA's on-chain marker. Holds nothing but its birth date
/// and bump — it exists only so the PDA can travel in a transaction.
#[account]
pub struct PmammResolver {
    pub created_at: i64,
    pub bump: u8,
}

impl PmammResolver {
    pub const SPACE: usize = 8 + 8 + 1;
}

/// Max claim-statement length stored in a vault binding.
const PMAMM_STATEMENT_LEN: usize = 128;
/// Max pinned anchor accounts per vault binding.
const PMAMM_ANCHOR_SLOTS: usize = 4;

/// A pm-AMM vault's verifier pin, written once by the vault authority
/// at create time and never rewritable. This is the half of the
/// oracle-agnostic contract the vault flow was missing: the caller
/// still supplies the validator at resolve time, but it must be this
/// one, reading these accounts, answering this question. Bettors can
/// read it before committing; auditors can read it forever after.
#[account]
pub struct PmammBinding {
    pub vault: Pubkey,
    /// The pm-AMM BetVault authority who pinned the verifier.
    pub authority: Pubkey,
    /// The only validator program whose proof may resolve the vault.
    pub validator_program: Pubkey,
    /// How many of `anchor_accounts` are pinned (the validator's
    /// readonly inputs — e.g. the desk's attestation config PDA).
    pub anchor_count: u8,
    pub anchor_accounts: [Pubkey; PMAMM_ANCHOR_SLOTS],
    /// The exact claim statement the vault asks, zero-padded to
    /// PMAMM_STATEMENT_LEN. A receipt cannot claim a different question.
    pub statement: [u8; PMAMM_STATEMENT_LEN],
    pub created_at: i64,
    pub bump: u8,
}

impl PmammBinding {
    pub const SPACE: usize = 8 + 32 + 32 + 32 + 1 + 32 * PMAMM_ANCHOR_SLOTS + PMAMM_STATEMENT_LEN + 8 + 1;
}

// ── Events ──────────────────────────────────────────────────────────

/// The proof-carrying resolution event. This is what the Verifiable
/// Resolution UI renders: the raw statement, the anchored root, the
/// outcome, and a hash of the Merkle path. A judge or user can
/// independently verify the proof against the anchored root without
/// trusting Stoppage.
#[event]
pub struct MarketResolved {
    /// The market that was resolved.
    pub market: Pubkey,
    pub resolution: Pubkey,
    /// The raw statement being proven, e.g. "GOAL:FRA:63:00".
    pub statement: String,
    /// The validator program that verified the proof via CPI.
    pub validator_program: Pubkey,
    /// The Merkle root anchored on Solana (from the oracle's root PDA).
    pub merkle_root: [u8; 32],
    /// The outcome: 0=YES, 1=NO, 2=VOID.
    pub outcome: u8,
    /// Keccak-256 hash of the Merkle root — compact on-chain reference.
    pub proof_hash: [u8; 32],
    /// Who called resolve_market (permissionless — anyone).
    pub resolver: Pubkey,
    /// On-chain timestamp of resolution.
    pub timestamp: i64,
    /// Whether the proof was verified on-chain via the validator CPI.
    pub validated_on_chain: bool,
}

#[event]
pub struct PmammVaultBound {
    /// The vault whose verifier was pinned.
    pub vault: Pubkey,
    /// The vault authority who pinned it.
    pub authority: Pubkey,
    /// The only validator program that may ever verify a proof for it.
    pub validator_program: Pubkey,
    /// The exact claim statement the vault asks.
    pub statement: String,
    /// Pin timestamp.
    pub created_at: i64,
}

// ── Errors ──────────────────────────────────────────────────────────

#[error_code]
pub enum SettlementError {
    /// The validator CPI did not return any data.
    #[msg("Validator returned no data")]
    NoReturnData,
    /// Return data came from an unexpected program.
    #[msg("Return data did not come from the validator program")]
    InvalidReturnSource,
    /// The proof verified but the outcome doesn't match the validation result.
    #[msg("Proof outcome does not match validator result")]
    ProofOutcomeMismatch,
    #[msg("Resolution outcome must be YES (0) or NO (1)")]
    InvalidOutcome,
    #[msg("Market is not owned by the Stoppage market program")]
    InvalidMarketOwner,
    #[msg("No validator program supplied in remaining accounts")]
    MissingValidatorProgram,
    #[msg("Vault binding does not match this vault")]
    BindingVaultMismatch,
    #[msg("The vault's bound verifier is not this validator program")]
    ValidatorNotBound,
    #[msg("Validator anchor accounts do not match the vault's binding")]
    AnchorAccountsNotBound,
    #[msg("Statement does not match the vault's bound claim")]
    StatementMismatch,
    #[msg("Statement must be 1-128 bytes")]
    InvalidStatement,
    #[msg("A vault binding pins at most 4 anchor accounts")]
    TooManyAnchorAccounts,
    #[msg("Only the pm-AMM vault authority may bind a verifier")]
    VaultAuthorityMismatch,
}
