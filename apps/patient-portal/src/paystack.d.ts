declare module "@paystack/inline-js" {
  export default class Paystack {
    resumeTransaction(code:string,handlers:{onSuccess:()=>void;onCancel:()=>void;onError:()=>void}):unknown;
  }
}
