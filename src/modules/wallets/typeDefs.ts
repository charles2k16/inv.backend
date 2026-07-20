export const walletsTypeDefs = /* GraphQL */ `
  enum TransactionType { DEPOSIT WITHDRAWAL REFERRAL_BONUS PROFIT_DISTRIBUTION INVESTMENT_PURCHASE INVESTMENT_COMPLETION ADJUSTMENT REFUND }
  enum TransactionStatus { PENDING COMPLETED FAILED REVERSED }

  type Wallet {
    id: ID!
    type: WalletType!
    balance: Decimal!
    lockedBalance: Decimal!
  }

  type WalletsOverview {
    investment: Wallet!
    referral: Wallet!
    withdrawable: Wallet!
  }

  type WalletTransaction {
    id: ID!
    type: TransactionType!
    status: TransactionStatus!
    amount: Decimal!
    balanceBefore: Decimal!
    balanceAfter: Decimal!
    description: String
    createdAt: DateTime!
  }

  extend type Query {
    myWallets: WalletsOverview! @auth(requires: ["investor"])
    myWalletTransactions(walletType: WalletType): [WalletTransaction!]! @auth(requires: ["investor"])
  }
`;
