<template>
  <!-- One sheet for the mailbox check: slides up on a phone, a centred card on a computer. Focus trap and Esc come from Dialog. -->
  <TransitionRoot as="template" :show="open">
    <Dialog as="div" class="relative z-[120]" @close="emit('close')">
      <TransitionChild as="template" enter="ease-out duration-200" enter-from="opacity-0" enter-to="opacity-100" leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0">
        <div class="fixed inset-0 bg-black/60" />
      </TransitionChild>
      <div class="fixed inset-0 flex items-end sm:items-center justify-center sm:p-4">
        <TransitionChild as="template" enter="ease-out duration-200 motion-reduce:duration-0" enter-from="translate-y-8 opacity-0" enter-to="translate-y-0 opacity-100" leave="ease-in duration-150" leave-from="opacity-100" leave-to="translate-y-8 opacity-0" @after-enter="emit('shown')">
          <DialogPanel class="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain bg-white text-gray-900 rounded-t-3xl sm:rounded-3xl p-4 sm:p-5" style="padding-bottom: max(1rem, env(safe-area-inset-bottom))">
            <div class="flex items-center justify-between gap-3">
              <DialogTitle class="text-lg font-extrabold">{{ title }}</DialogTitle>
              <button type="button" class="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-gray-500 hover:bg-gray-100" :aria-label="closeLabel" @click="emit('close')">
                <XMarkIcon class="h-5 w-5" />
              </button>
            </div>
            <slot />
          </DialogPanel>
        </TransitionChild>
      </div>
    </Dialog>
  </TransitionRoot>
</template>

<script setup>
import { Dialog, DialogPanel, DialogTitle, TransitionChild, TransitionRoot } from '@headlessui/vue'
import { XMarkIcon } from '@heroicons/vue/24/outline'

defineProps({ open: { type: Boolean, required: true }, title: { type: String, required: true }, closeLabel: { type: String, default: 'Cerrar' } })
const emit = defineEmits(['close', 'shown'])
</script>
