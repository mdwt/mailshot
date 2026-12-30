import * as cdk from "aws-cdk-lib";
import * as sfn from "aws-cdk-lib/aws-stepfunctions";
import * as tasks from "aws-cdk-lib/aws-stepfunctions-tasks";
import type * as lambda from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";
import { durationToSeconds, pascalCase, sequenceStateMachineName } from "@mailshot/shared";
import type {
  SequenceDefinition,
  SequenceStep,
  SendStep,
  WaitStep,
  ConditionStep,
  ChoiceStep,
  SenderConfig,
} from "@mailshot/shared";

type RuntimeSenderConfig = Omit<SenderConfig, "captureReplies" | "forwardRepliesTo">;

export interface StateMachinesProps {
  stackName: string;
  sendEmailFn: lambda.IFunction;
  checkConditionFn: lambda.IFunction;
  sequences: SequenceDefinition[];
}

export class StateMachinesConstruct extends Construct {
  public readonly stateMachines: Map<string, sfn.StateMachine>;

  private readonly retryConfig: sfn.RetryProps = {
    errors: ["States.TaskFailed"],
    interval: cdk.Duration.seconds(60),
    maxAttempts: 3,
    backoffRate: 2,
  };

  constructor(scope: Construct, id: string, props: StateMachinesProps) {
    super(scope, id);

    this.stateMachines = new Map();

    for (const seq of props.sequences) {
      const sm = this.buildSequence(
        seq,
        props.sendEmailFn,
        props.checkConditionFn,
        props.stackName,
      );
      this.stateMachines.set(seq.id, sm);
    }
  }

  private buildSequence(
    def: SequenceDefinition,
    sendEmailFn: lambda.IFunction,
    checkConditionFn: lambda.IFunction,
    stackName: string,
  ): sfn.StateMachine {
    const prefix = pascalCase(def.id);

    const register = new tasks.LambdaInvoke(this, `${prefix}-Register`, {
      lambdaFunction: sendEmailFn,
      payload: sfn.TaskInput.fromObject({
        action: "register",
        sequenceId: def.id,
        transactional: def.transactional ?? false,
        "subscriber.$": "$.subscriber",
        "executionArn.$": "$$.Execution.Id",
      }),
      resultPath: "$.context",
      payloadResponseOnly: true,
    });

    // Strip CDK-only reply routing fields before embedding sender in ASL payloads.
    const {
      captureReplies: _captureReplies,
      forwardRepliesTo: _forwardRepliesTo,
      ...senderPayload
    } = def.sender;

    const chain = this.buildChain(
      prefix,
      def.steps,
      sendEmailFn,
      checkConditionFn,
      { counter: 0 },
      def.id,
      senderPayload,
      def.transactional ?? false,
    );

    const complete = new tasks.LambdaInvoke(this, `${prefix}-Complete`, {
      lambdaFunction: sendEmailFn,
      payload: sfn.TaskInput.fromObject({
        action: "complete",
        sequenceId: def.id,
        "subscriber.$": "$.subscriber",
        "executionArn.$": "$$.Execution.Id",
      }),
      resultPath: sfn.JsonPath.DISCARD,
      payloadResponseOnly: true,
    });

    const succeed = new sfn.Succeed(this, `${prefix}-Done`);

    const definition: sfn.IChainable = chain
      ? register.next(chain).next(complete).next(succeed)
      : register.next(complete).next(succeed);

    return new sfn.StateMachine(this, `${prefix}Sequence`, {
      stateMachineName: sequenceStateMachineName(stackName, def.id),
      definitionBody: sfn.DefinitionBody.fromChainable(definition),
      timeout: cdk.Duration.minutes(def.timeoutMinutes),
    });
  }

  private buildChain(
    prefix: string,
    steps: SequenceStep[],
    sendEmailFn: lambda.IFunction,
    checkConditionFn: lambda.IFunction,
    ctx: { counter: number },
    sequenceId: string,
    sender: RuntimeSenderConfig,
    transactional: boolean,
  ): sfn.Chain | null {
    let chain: sfn.Chain | null = null;

    for (const step of steps) {
      ctx.counter++;
      const n = ctx.counter;
      let state: sfn.IChainable;

      switch (step.type) {
        case "send":
          state = this.buildSendStep(
            prefix,
            n,
            step,
            sendEmailFn,
            sequenceId,
            sender,
            transactional,
          );
          break;
        case "wait":
          state = this.buildWaitStep(prefix, n, step);
          break;
        case "condition":
          state = this.buildConditionStep(
            prefix,
            n,
            step,
            sendEmailFn,
            checkConditionFn,
            ctx,
            sequenceId,
            sender,
            transactional,
          );
          break;
        case "choice":
          state = this.buildChoiceStep(
            prefix,
            n,
            step,
            sendEmailFn,
            checkConditionFn,
            ctx,
            sequenceId,
            sender,
            transactional,
          );
          break;
        default: {
          const _exhaustive: never = step;
          throw new Error(`Unhandled sequence step: ${JSON.stringify(_exhaustive)}`);
        }
      }

      chain = chain ? chain.next(state) : sfn.Chain.start(state);
    }

    return chain;
  }

  private buildSendStep(
    prefix: string,
    n: number,
    step: SendStep,
    sendEmailFn: lambda.IFunction,
    sequenceId: string,
    sender: RuntimeSenderConfig,
    transactional: boolean,
  ): tasks.LambdaInvoke {
    const sendTarget =
      step.variants !== undefined
        ? { variants: step.variants }
        : { templateKey: step.templateKey, subject: step.subject };

    const task = new tasks.LambdaInvoke(this, `${prefix}-Send${n}`, {
      lambdaFunction: sendEmailFn,
      payload: sfn.TaskInput.fromObject({
        action: "send",
        ...sendTarget,
        sequenceId,
        sender,
        transactional,
        "subscriber.$": "$.subscriber",
      }),
      resultPath: "$.sendResult",
      payloadResponseOnly: true,
    });
    task.addRetry(this.retryConfig);
    return task;
  }

  private buildWaitStep(prefix: string, n: number, step: WaitStep): sfn.Wait {
    return new sfn.Wait(this, `${prefix}-Wait${n}`, {
      time: sfn.WaitTime.duration(cdk.Duration.seconds(durationToSeconds(step))),
    });
  }

  private buildConditionStep(
    prefix: string,
    n: number,
    step: ConditionStep,
    sendEmailFn: lambda.IFunction,
    checkConditionFn: lambda.IFunction,
    ctx: { counter: number },
    sequenceId: string,
    sender: RuntimeSenderConfig,
    transactional: boolean,
  ): sfn.IChainable {
    let checkPayload: Record<string, string>;
    switch (step.check) {
      case "subscriber_field_exists":
        checkPayload = { check: step.check, field: step.field };
        break;
      case "subscriber_field_equals":
        checkPayload = { check: step.check, field: step.field, value: step.value };
        break;
      case "has_been_sent":
        checkPayload = { check: step.check, templateKey: step.templateKey };
        break;
      default: {
        const _exhaustive: never = step;
        throw new Error(`Unhandled condition check: ${JSON.stringify(_exhaustive)}`);
      }
    }

    const checkTask = new tasks.LambdaInvoke(this, `${prefix}-Check${n}`, {
      lambdaFunction: checkConditionFn,
      payload: sfn.TaskInput.fromObject({
        ...checkPayload,
        "subscriber.$": "$.subscriber",
      }),
      resultPath: "$.conditionResult",
      payloadResponseOnly: true,
    });
    checkTask.addRetry(this.retryConfig);

    const thenChain = this.buildChain(
      prefix,
      step.then,
      sendEmailFn,
      checkConditionFn,
      ctx,
      sequenceId,
      sender,
      transactional,
    );
    const elseChain = this.buildChain(
      prefix,
      step.else ?? [],
      sendEmailFn,
      checkConditionFn,
      ctx,
      sequenceId,
      sender,
      transactional,
    );

    const choice = new sfn.Choice(this, `${prefix}-Cond${n}`);
    const thenState = thenChain ?? new sfn.Pass(this, `${prefix}-ThenPass${n}`);
    const elseState = elseChain ?? new sfn.Pass(this, `${prefix}-ElsePass${n}`);

    choice
      .when(sfn.Condition.booleanEquals("$.conditionResult.result", true), thenState)
      .otherwise(elseState);

    const converge = new sfn.Pass(this, `${prefix}-CondMerge${n}`);
    choice.afterwards().next(converge);

    // Use a custom chain so the end state is converge (chainable), not Choice.
    const checkChain = sfn.Chain.start(checkTask).next(choice);
    return sfn.Chain.custom(checkChain.startState, [converge], converge);
  }

  private buildChoiceStep(
    prefix: string,
    n: number,
    step: ChoiceStep,
    sendEmailFn: lambda.IFunction,
    checkConditionFn: lambda.IFunction,
    ctx: { counter: number },
    sequenceId: string,
    sender: RuntimeSenderConfig,
    transactional: boolean,
  ): sfn.IChainable {
    const choice = new sfn.Choice(this, `${prefix}-Choice${n}`);

    for (const branch of step.branches) {
      const branchChain = this.buildChain(
        prefix,
        branch.steps,
        sendEmailFn,
        checkConditionFn,
        ctx,
        sequenceId,
        sender,
        transactional,
      );
      if (branchChain) {
        choice.when(sfn.Condition.stringEquals(step.field, branch.value), branchChain);
      }
    }

    if (step.default && step.default.length > 0) {
      const defaultChain = this.buildChain(
        prefix,
        step.default,
        sendEmailFn,
        checkConditionFn,
        ctx,
        sequenceId,
        sender,
        transactional,
      );
      if (defaultChain) {
        choice.otherwise(defaultChain);
      } else {
        ctx.counter++;
        choice.otherwise(new sfn.Pass(this, `${prefix}-DefaultPass${ctx.counter}`));
      }
    } else {
      ctx.counter++;
      choice.otherwise(new sfn.Pass(this, `${prefix}-DefaultPass${ctx.counter}`));
    }

    const converge = new sfn.Pass(this, `${prefix}-ChoiceMerge${n}`);
    choice.afterwards().next(converge);

    // Return a custom chain ending at converge so subsequent steps can attach after Choice.
    return sfn.Chain.custom(choice.startState, [converge], converge);
  }
}
